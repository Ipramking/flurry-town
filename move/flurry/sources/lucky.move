/// Lucky Igloo: a prize wheel whose every spin is drawn with Sui's on-chain randomness (the Random object at 0x8),
/// so nobody (not even the game server) can pick or predict the result. The server pays the spin fee in Flakes
/// off the player's balance before it sends the transaction, then pays out whatever the Spun event says.
/// Prizes are Flakes or cosmetics: no cash value, odds are public on the Wheel object.
module flurry::lucky;

use std::string::String;
use sui::event;
use sui::random::{Random, new_generator};
use flurry::town::GameCap;

const EBadPrizes: u64 = 1;

public struct Prize has copy, drop, store {
    /// Flakes paid out (0 for a cosmetic prize or a miss)
    flakes: u64,
    /// cosmetic sku ("" if none), e.g. "acc:halo"
    sku: String,
    weight: u64,
}

public struct Wheel has key {
    id: UID,
    prizes: vector<Prize>,
    total: u64,
    spins: u64,
}

public struct Spun has copy, drop {
    wheel: ID,
    player: address,
    slot: u64,
    flakes: u64,
    sku: String,
    roll: u64,
}

/// Server: put a wheel in the igloo (shared, so anyone can read the odds).
public fun open(_: &GameCap, flakes: vector<u64>, skus: vector<String>, weights: vector<u64>, ctx: &mut TxContext) {
    let mut w = Wheel { id: object::new(ctx), prizes: vector[], total: 0, spins: 0 };
    set(&mut w, flakes, skus, weights);
    transfer::share_object(w);
}

/// Server: change the prizes (published odds change with them).
public fun set_prizes(w: &mut Wheel, _: &GameCap, flakes: vector<u64>, skus: vector<String>, weights: vector<u64>) {
    set(w, flakes, skus, weights);
}

fun set(w: &mut Wheel, flakes: vector<u64>, skus: vector<String>, weights: vector<u64>) {
    let n = flakes.length();
    assert!(n > 0 && n <= 16 && skus.length() == n && weights.length() == n, EBadPrizes);
    w.prizes = vector[];
    w.total = 0;
    let mut i = 0;
    while (i < n) {
        assert!(weights[i] > 0, EBadPrizes);
        w.prizes.push_back(Prize { flakes: flakes[i], sku: skus[i], weight: weights[i] });
        w.total = w.total + weights[i];
        i = i + 1;
    };
}

/// Server: spin for a player. Private entry with Random, as Sui requires, so no other code can wrap it and
/// throw away results it doesn't like.
entry fun spin(w: &mut Wheel, _: &GameCap, r: &Random, player: address, ctx: &mut TxContext) {
    let mut g = new_generator(r, ctx);
    let roll = g.generate_u64_in_range(0, w.total - 1);
    let slot = pick(w, roll);
    let p = w.prizes[slot];
    w.spins = w.spins + 1;
    event::emit(Spun { wheel: object::id(w), player, slot, flakes: p.flakes, sku: p.sku, roll });
}

fun pick(w: &Wheel, roll: u64): u64 {
    let mut acc = 0;
    let mut i = 0;
    let n = w.prizes.length();
    while (i < n) {
        acc = acc + w.prizes[i].weight;
        if (roll < acc) return i;
        i = i + 1;
    };
    n - 1
}

public fun total(w: &Wheel): u64 { w.total }

public fun spins(w: &Wheel): u64 { w.spins }

/// (flakes, sku, weight) of slot i
public fun prize(w: &Wheel, i: u64): (u64, String, u64) {
    let p = &w.prizes[i];
    (p.flakes, p.sku, p.weight)
}

#[test_only]
public fun pick_for_testing(w: &Wheel, roll: u64): u64 { pick(w, roll) }

#[test_only]
public fun spin_for_testing(w: &mut Wheel, cap: &GameCap, r: &Random, player: address, ctx: &mut TxContext) {
    spin(w, cap, r, player, ctx)
}
