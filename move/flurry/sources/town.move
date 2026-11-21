/// Flurry Town on Sui: the town registry.
///
/// The game server is the referee for real-time play. Once it has verified play, it writes here in batches:
/// it credits Flakes, keeps profiles and records how each NPC feels about each player.
/// Players spend their own on-chain Flakes (cosmetics, Lucky Igloo) in transactions they sign;
/// the server sponsors the gas. Flakes have no cash value: there is no way to withdraw them.
module flurry::town;

use std::string::String;
use sui::clock;
use sui::event;
use sui::table::{Self, Table};

const ENotEnoughFlakes: u64 = 1;
const ENoProfile: u64 = 2;
const ETextTooLong: u64 = 3;

const MAX_NAME: u64 = 24;
const MAX_LOOK: u64 = 96;

/// Held by the publisher; can mint more GameCaps (one per server key) and retire the town's writers.
public struct AdminCap has key, store { id: UID }

/// Held by the game server: the only thing that can credit Flakes, record NPC standing and post results.
public struct GameCap has key, store { id: UID }

public struct Profile has store {
    name: String,
    /// "fur|acc,acc": the look other players see
    look: String,
    /// spendable on-chain Flakes
    flakes: u64,
    /// lifetime Flakes credited
    earned: u64,
    runs: u64,
    since_ms: u64,
}

public struct StandingKey has copy, drop, store { npc: String, player: address }

/// How one NPC remembers one player. The NPC's words come from Engram (Walrus); the numbers live here.
public struct Standing has copy, drop, store {
    helped: u64,
    hurt: u64,
    gifts: u64,
    missions: u64,
    last_ms: u64,
}

public struct Town has key {
    id: UID,
    profiles: Table<address, Profile>,
    standing: Table<StandingKey, Standing>,
    players: u64,
    flakes_credited: u64,
    flakes_spent: u64,
}

public struct Credited has copy, drop { player: address, amount: u64, balance: u64 }
public struct Spent has copy, drop { player: address, amount: u64, balance: u64 }
public struct StandingChanged has copy, drop {
    npc: String,
    player: address,
    helped: u64,
    hurt: u64,
    gifts: u64,
    missions: u64,
}

fun init(ctx: &mut TxContext) {
    transfer::share_object(new_town(ctx));
    transfer::transfer(AdminCap { id: object::new(ctx) }, ctx.sender());
    transfer::transfer(GameCap { id: object::new(ctx) }, ctx.sender());
}

fun new_town(ctx: &mut TxContext): Town {
    Town {
        id: object::new(ctx),
        profiles: table::new(ctx),
        standing: table::new(ctx),
        players: 0,
        flakes_credited: 0,
        flakes_spent: 0,
    }
}

/// A key for another server instance (or a rotated key). Retire an old key by burning its cap.
public fun new_game_cap(_: &AdminCap, ctx: &mut TxContext): GameCap {
    GameCap { id: object::new(ctx) }
}

public fun burn_game_cap(cap: GameCap) {
    let GameCap { id } = cap;
    id.delete();
}

fun ensure_profile(town: &mut Town, player: address, name: String) {
    assert!(name.length() <= MAX_NAME, ETextTooLong);
    if (!town.profiles.contains(player)) {
        town.profiles.add(player, Profile {
            name,
            look: b"eef3fa|headset".to_string(),
            flakes: 0,
            earned: 0,
            runs: 0,
            since_ms: clock::borrow().timestamp_ms(),
        });
        town.players = town.players + 1;
    } else if (name.length() > 0) {
        town.profiles.borrow_mut(player).name = name;
    };
}

/// Server: credit verified Flakes (and runs played) to a player. Batched many to a transaction.
public fun credit(
    town: &mut Town,
    _: &GameCap,
    player: address,
    name: String,
    amount: u64,
    runs: u64,
) {
    ensure_profile(town, player, name);
    let p = town.profiles.borrow_mut(player);
    p.flakes = p.flakes + amount;
    p.earned = p.earned + amount;
    p.runs = p.runs + runs;
    let balance = p.flakes;
    town.flakes_credited = town.flakes_credited + amount;
    event::emit(Credited { player, amount, balance });
}

/// Server: the look a player picked in the wardrobe.
public fun set_look(town: &mut Town, _: &GameCap, player: address, look: String) {
    assert!(look.length() <= MAX_LOOK, ETextTooLong);
    ensure_profile(town, player, b"".to_string());
    town.profiles.borrow_mut(player).look = look;
}

/// Server: add what happened between an NPC and a player (help, hurt, gifts, missions done).
public fun record(
    town: &mut Town,
    _: &GameCap,
    npc: String,
    player: address,
    helped: u64,
    hurt: u64,
    gifts: u64,
    missions: u64,
) {
    assert!(npc.length() <= MAX_NAME, ETextTooLong);
    let key = StandingKey { npc, player };
    if (!town.standing.contains(key)) {
        town.standing.add(key, Standing { helped: 0, hurt: 0, gifts: 0, missions: 0, last_ms: 0 });
    };
    let s = town.standing.borrow_mut(key);
    s.helped = s.helped + helped;
    s.hurt = s.hurt + hurt;
    s.gifts = s.gifts + gifts;
    s.missions = s.missions + missions;
    s.last_ms = clock::borrow().timestamp_ms();
    event::emit(StandingChanged {
        npc,
        player,
        helped: s.helped,
        hurt: s.hurt,
        gifts: s.gifts,
        missions: s.missions,
    });
}

/// Server: Flakes spent inside the game (gifts to NPCs, shop purchases it fulfils), mirrored on-chain.
/// Never goes below zero: the game's ledger is the referee for what a player can afford.
public fun debit(town: &mut Town, _: &GameCap, player: address, amount: u64) {
    if (!town.profiles.contains(player) || amount == 0) return;
    let p = town.profiles.borrow_mut(player);
    let take = if (p.flakes < amount) p.flakes else amount;
    p.flakes = p.flakes - take;
    let balance = p.flakes;
    town.flakes_spent = town.flakes_spent + take;
    event::emit(Spent { player, amount: take, balance });
}

/// Package-only: spend a player's own Flakes (called from purchases they sign).
public(package) fun spend(town: &mut Town, player: address, amount: u64) {
    assert!(town.profiles.contains(player), ENoProfile);
    let p = town.profiles.borrow_mut(player);
    assert!(p.flakes >= amount, ENotEnoughFlakes);
    p.flakes = p.flakes - amount;
    let balance = p.flakes;
    town.flakes_spent = town.flakes_spent + amount;
    event::emit(Spent { player, amount, balance });
}

/// Package-only: prizes from Lucky Igloo land as Flakes.
public(package) fun grant(town: &mut Town, player: address, amount: u64) {
    ensure_profile(town, player, b"".to_string());
    let p = town.profiles.borrow_mut(player);
    p.flakes = p.flakes + amount;
    let balance = p.flakes;
    town.flakes_credited = town.flakes_credited + amount;
    event::emit(Credited { player, amount, balance });
}

// ---- reads

public fun has_profile(town: &Town, player: address): bool { town.profiles.contains(player) }

public fun flakes(town: &Town, player: address): u64 {
    if (town.profiles.contains(player)) town.profiles.borrow(player).flakes else 0
}

public fun earned(town: &Town, player: address): u64 {
    if (town.profiles.contains(player)) town.profiles.borrow(player).earned else 0
}

public fun look(town: &Town, player: address): String {
    assert!(town.profiles.contains(player), ENoProfile);
    town.profiles.borrow(player).look
}

public fun players(town: &Town): u64 { town.players }

/// (helped, hurt, gifts, missions) for one NPC and one player; zeros if they've never met.
public fun standing(town: &Town, npc: String, player: address): (u64, u64, u64, u64) {
    let key = StandingKey { npc, player };
    if (!town.standing.contains(key)) return (0, 0, 0, 0);
    let s = town.standing.borrow(key);
    (s.helped, s.hurt, s.gifts, s.missions)
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}
