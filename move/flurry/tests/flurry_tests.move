#[test_only]
module flurry::flurry_tests;

use std::string::String;
use sui::test_scenario::{Self as ts, Scenario};
use flurry::board::{Self, Board};
use flurry::cosmetic::{Self, Cosmetic, Shop};
use flurry::town::{Self, GameCap, Town};
use flurry::trophy::{Self, Trophy};

const ADMIN: address = @0xA;
const ALICE: address = @0xA11CE;
const BOB: address = @0xB0B;

fun s(b: vector<u8>): String { b.to_string() }

fun setup(): Scenario {
    let mut sc = ts::begin(ADMIN);
    town::init_for_testing(sc.ctx());
    cosmetic::init_for_testing(sc.ctx());
    sc
}

fun stock_halo(sc: &mut Scenario, price: u64, limit: u64) {
    sc.next_tx(ADMIN);
    let cap = sc.take_from_sender<GameCap>();
    let mut shop = sc.take_shared<Shop>();
    shop.stock(&cap, s(b"acc:halo"), s(b"acc"), s(b"halo"), s(b"Halo"), 2, s(b"https://walrus/halo.png"), price, limit);
    ts::return_shared(shop);
    sc.return_to_sender(cap);
}

fun credit(sc: &mut Scenario, who: address, amount: u64) {
    sc.next_tx(ADMIN);
    let cap = sc.take_from_sender<GameCap>();
    let mut town = sc.take_shared<Town>();
    town.credit(&cap, who, s(b"yeti"), amount, 1);
    ts::return_shared(town);
    sc.return_to_sender(cap);
}

fun buy(sc: &mut Scenario, who: address) {
    sc.next_tx(who);
    let mut town = sc.take_shared<Town>();
    let mut shop = sc.take_shared<Shop>();
    let c = cosmetic::buy(&mut town, &mut shop, s(b"acc:halo"), sc.ctx());
    transfer::public_transfer(c, who);
    ts::return_shared(town);
    ts::return_shared(shop);
}

#[test]
fun credits_add_up_and_buying_spends_your_own_flakes() {
    let mut sc = setup();
    credit(&mut sc, ALICE, 120);
    credit(&mut sc, ALICE, 30);
    stock_halo(&mut sc, 100, 0);
    sc.next_tx(ADMIN);
    {
        let town = sc.take_shared<Town>();
        assert!(town.flakes(ALICE) == 150);
        assert!(town.earned(ALICE) == 150);
        assert!(town.players() == 1);
        ts::return_shared(town);
    };
    buy(&mut sc, ALICE);
    sc.next_tx(ALICE);
    {
        let town = sc.take_shared<Town>();
        assert!(town.flakes(ALICE) == 50);
        assert!(town.earned(ALICE) == 150); // spending never lowers lifetime earnings
        ts::return_shared(town);
        let c = sc.take_from_sender<Cosmetic>();
        assert!(c.item() == s(b"halo") && c.kind() == s(b"acc"));
        sc.return_to_sender(c);
    };
    sc.end();
}

#[test]
fun server_debits_mirror_in_game_spending_and_never_go_negative() {
    let mut sc = setup();
    credit(&mut sc, ALICE, 30);
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<GameCap>();
        let mut town = sc.take_shared<Town>();
        town.debit(&cap, ALICE, 5);
        assert!(town.flakes(ALICE) == 25);
        town.debit(&cap, ALICE, 100);
        assert!(town.flakes(ALICE) == 0);
        town.debit(&cap, BOB, 10); // never met: nothing to take
        assert!(town.earned(ALICE) == 30);
        ts::return_shared(town);
        sc.return_to_sender(cap);
    };
    sc.end();
}

#[test, expected_failure(abort_code = flurry::town::ENotEnoughFlakes)]
fun cant_spend_more_than_you_have() {
    let mut sc = setup();
    credit(&mut sc, ALICE, 40);
    stock_halo(&mut sc, 100, 0);
    buy(&mut sc, ALICE);
    sc.end();
}

#[test, expected_failure(abort_code = flurry::town::ENoProfile)]
fun strangers_cant_buy() {
    let mut sc = setup();
    stock_halo(&mut sc, 1, 0);
    buy(&mut sc, BOB);
    sc.end();
}

#[test, expected_failure(abort_code = flurry::cosmetic::ESoldOut)]
fun limited_items_sell_out() {
    let mut sc = setup();
    credit(&mut sc, ALICE, 100);
    credit(&mut sc, BOB, 100);
    stock_halo(&mut sc, 10, 1);
    buy(&mut sc, ALICE);
    buy(&mut sc, BOB);
    sc.end();
}

#[test]
fun npcs_remember_who_helped_and_who_hurt() {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<GameCap>();
        let mut town = sc.take_shared<Town>();
        town.record(&cap, s(b"Frosty"), ALICE, 1, 0, 0, 1);
        town.record(&cap, s(b"Frosty"), ALICE, 2, 0, 1, 0);
        town.record(&cap, s(b"Sleet"), BOB, 0, 3, 0, 0);
        let (helped, hurt, gifts, missions) = town.standing(s(b"Frosty"), ALICE);
        assert!(helped == 3 && hurt == 0 && gifts == 1 && missions == 1);
        let (_, hurt_b, _, _) = town.standing(s(b"Sleet"), BOB);
        assert!(hurt_b == 3);
        let (h0, x0, g0, m0) = town.standing(s(b"Frosty"), BOB);
        assert!(h0 == 0 && x0 == 0 && g0 == 0 && m0 == 0);
        ts::return_shared(town);
        sc.return_to_sender(cap);
    };
    sc.end();
}

#[test]
fun boards_keep_each_players_best_in_order() {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<GameCap>();
        board::open(&cap, s(b"dash"), false, 3, sc.ctx());
        sc.return_to_sender(cap);
    };
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<GameCap>();
        let mut b = sc.take_shared<Board>();
        assert!(b.post(&cap, ALICE, s(b"alice"), 500, s(b"blobA")) == 1);
        assert!(b.post(&cap, BOB, s(b"bob"), 700, s(b"blobB")) == 1);
        assert!(b.post(&cap, ALICE, s(b"alice"), 400, s(b"")) == 0); // worse than her best: ignored
        assert!(b.post(&cap, ALICE, s(b"alice"), 900, s(b"blobA2")) == 1);
        assert!(b.length() == 2);
        let (p, score, replay) = b.entry(0);
        assert!(p == ALICE && score == 900 && replay == s(b"blobA2"));
        assert!(b.rank_of(BOB) == 2);
        assert!(b.post(&cap, @0xC, s(b"c"), 100, s(b"")) == 3);
        assert!(b.post(&cap, @0xD, s(b"d"), 50, s(b"")) == 0); // full board, lower than everyone
        assert!(b.length() == 3 && b.rank_of(@0xD) == 0);
        ts::return_shared(b);
        sc.return_to_sender(cap);
    };
    sc.end();
}

#[test]
fun race_boards_rank_lower_times_first() {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<GameCap>();
        board::open(&cap, s(b"race"), true, 5, sc.ctx());
        sc.return_to_sender(cap);
    };
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<GameCap>();
        let mut b = sc.take_shared<Board>();
        assert!(b.post(&cap, ALICE, s(b"alice"), 61_000, s(b"r1")) == 1);
        assert!(b.post(&cap, BOB, s(b"bob"), 59_000, s(b"r2")) == 1);
        assert!(b.rank_of(ALICE) == 2);
        assert!(b.post(&cap, ALICE, s(b"alice"), 58_500, s(b"r3")) == 1);
        assert!(b.rank_of(BOB) == 2);
        ts::return_shared(b);
        sc.return_to_sender(cap);
    };
    sc.end();
}

#[test]
fun trophies_land_with_the_winner() {
    let mut sc = setup();
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<GameCap>();
        trophy::award(&cap, ALICE, s(b"dash"), s(b"Avalanche Champion"), 1, s(b"2026-W48"), s(b"https://walrus/t.png"), sc.ctx());
        sc.return_to_sender(cap);
    };
    sc.next_tx(ALICE);
    {
        let t = sc.take_from_sender<Trophy>();
        assert!(t.rank() == 1 && t.game() == s(b"dash"));
        sc.return_to_sender(t);
    };
    sc.end();
}

#[test]
fun lucky_wheel_draws_from_public_odds() {
    let mut sc = ts::begin(@0x0);
    sui::random::create_for_testing(sc.ctx());
    sc.next_tx(@0x0);
    {
        let mut r = sc.take_shared<sui::random::Random>();
        r.update_randomness_state_for_testing(0, x"1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F1F", sc.ctx());
        ts::return_shared(r);
    };
    sc.next_tx(ADMIN);
    town::init_for_testing(sc.ctx());
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<GameCap>();
        flurry::lucky::open(&cap, vector[0, 5, 100], vector[s(b""), s(b""), s(b"acc:halo")], vector[50, 40, 10], sc.ctx());
        sc.return_to_sender(cap);
    };
    sc.next_tx(ADMIN);
    {
        let cap = sc.take_from_sender<GameCap>();
        let mut w = sc.take_shared<flurry::lucky::Wheel>();
        let r = sc.take_shared<sui::random::Random>();
        assert!(w.total() == 100);
        assert!(flurry::lucky::pick_for_testing(&w, 0) == 0 && flurry::lucky::pick_for_testing(&w, 49) == 0);
        assert!(flurry::lucky::pick_for_testing(&w, 50) == 1 && flurry::lucky::pick_for_testing(&w, 89) == 1);
        assert!(flurry::lucky::pick_for_testing(&w, 90) == 2 && flurry::lucky::pick_for_testing(&w, 99) == 2);
        let mut i = 0;
        while (i < 20) {
            flurry::lucky::spin_for_testing(&mut w, &cap, &r, ALICE, sc.ctx());
            i = i + 1;
        };
        assert!(w.spins() == 20);
        let (f, _, wt) = w.prize(2);
        assert!(f == 100 && wt == 10);
        ts::return_shared(w);
        ts::return_shared(r);
        sc.return_to_sender(cap);
    };
    sc.end();
}
