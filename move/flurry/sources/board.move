/// Leaderboards on Sui. Each game has a shared Board holding its top N players (best entry per player).
/// Every entry carries the Walrus blob id of the run's replay, so anyone can rewatch (and re-check) a record.
/// Only the game server posts, after it has verified the run.
module flurry::board;

use std::string::String;
use sui::clock;
use sui::event;
use flurry::town::GameCap;

const ETextTooLong: u64 = 1;
const EBadSize: u64 = 2;

public struct Entry has copy, drop, store {
    player: address,
    name: String,
    score: u64,
    /// Walrus blob id of the replay ("" if none)
    replay: String,
    at_ms: u64,
}

public struct Board has key {
    id: UID,
    game: String,
    /// true for times (Snow Race), false for points (Avalanche Dash)
    lower_is_better: bool,
    size: u64,
    entries: vector<Entry>,
}

public struct Posted has copy, drop {
    board: ID,
    game: String,
    player: address,
    score: u64,
    rank: u64,
    replay: String,
}

/// Server: open a board for a game (shared, so everyone can read it).
public fun open(_: &GameCap, game: String, lower_is_better: bool, size: u64, ctx: &mut TxContext) {
    assert!(size > 0 && size <= 100, EBadSize);
    assert!(game.length() <= 24, ETextTooLong);
    transfer::share_object(Board { id: object::new(ctx), game, lower_is_better, size, entries: vector[] });
}

fun better(lower: bool, a: u64, b: u64): bool {
    if (lower) a < b else a > b
}

fun index_of(entries: &vector<Entry>, player: address): Option<u64> {
    let mut i = 0;
    let n = entries.length();
    while (i < n) {
        if (entries[i].player == player) return option::some(i);
        i = i + 1;
    };
    option::none()
}

/// Server: post a verified score. Keeps each player's best only; returns the rank (1-based) or 0 if it didn't place.
public fun post(
    board: &mut Board,
    _: &GameCap,
    player: address,
    name: String,
    score: u64,
    replay: String,
): u64 {
    assert!(name.length() <= 24 && replay.length() <= 96, ETextTooLong);
    let lower = board.lower_is_better;
    let mine = index_of(&board.entries, player);
    if (mine.is_some()) {
        let i = mine.destroy_some();
        if (!better(lower, score, board.entries[i].score)) return 0;
        board.entries.remove(i);
    };
    let mut pos = 0;
    let n = board.entries.length();
    while (pos < n && !better(lower, score, board.entries[pos].score)) pos = pos + 1;
    if (pos >= board.size) return 0;
    board.entries.insert(Entry { player, name, score, replay, at_ms: clock::borrow().timestamp_ms() }, pos);
    if (board.entries.length() > board.size) {
        board.entries.pop_back();
    };
    event::emit(Posted { board: object::id(board), game: board.game, player, score, rank: pos + 1, replay });
    pos + 1
}

// ---- reads

public fun game(board: &Board): String { board.game }

public fun length(board: &Board): u64 { board.entries.length() }

/// (player, score, replay) at a 0-based index
public fun entry(board: &Board, i: u64): (address, u64, String) {
    let e = &board.entries[i];
    (e.player, e.score, e.replay)
}

/// 1-based rank of a player, 0 if not on the board
public fun rank_of(board: &Board, player: address): u64 {
    let i = index_of(&board.entries, player);
    if (i.is_some()) i.destroy_some() + 1 else 0
}
