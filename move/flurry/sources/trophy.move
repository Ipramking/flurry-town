/// Trophies: soulbound proof of something earned (records, podiums, first wins, MVP, helping the town, jackpots). `key` without `store`, so only this module can move one,
/// and it never does after the award. Wallets show them through Display (image hosted on Walrus).
module flurry::trophy;

use std::internal;
use std::string::String;
use sui::clock;
use sui::display_registry::{Self, DisplayCap, DisplayRegistry};
use sui::event;
use flurry::town::{AdminCap, GameCap};

public struct Trophy has key {
    id: UID,
    game: String,
    title: String,
    rank: u64,
    season: String,
    image: String,
    at_ms: u64,
}

public struct Awarded has copy, drop { trophy: ID, to: address, game: String, rank: u64, season: String }

/// Admin, once after publishing: how wallets and explorers show a trophy (Display V2, from the system registry).
/// Gated by AdminCap so nobody else can claim the display for our type.
public fun setup_display(registry: &mut DisplayRegistry, _: &AdminCap, ctx: &mut TxContext): DisplayCap<Trophy> {
    let (mut d, cap) = display_registry::new<Trophy>(registry, internal::permit(), ctx);
    d.set(&cap, b"name".to_string(), b"{title}".to_string());
    d.set(&cap, b"description".to_string(), b"A Flurry Town trophy for {game}, earned {season}. Soulbound: earned, not bought.".to_string());
    d.set(&cap, b"image_url".to_string(), b"{image}".to_string());
    d.share();
    cap
}

/// Server: award a trophy (shared/trophies.js lists them). It goes straight to the player and stays there.
/// rank: the podium place for podium trophies, 1 for records, 0 otherwise.
public fun award(
    _: &GameCap,
    to: address,
    game: String,
    title: String,
    rank: u64,
    season: String,
    image: String,
    ctx: &mut TxContext,
) {
    let t = Trophy { id: object::new(ctx), game, title, rank, season, image, at_ms: clock::borrow().timestamp_ms() };
    event::emit(Awarded { trophy: object::id(&t), to, game: t.game, rank, season: t.season });
    transfer::transfer(t, to);
}

public fun rank(t: &Trophy): u64 { t.rank }

public fun game(t: &Trophy): String { t.game }
