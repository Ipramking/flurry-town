/// Cosmetics: fur colours and accessories as objects the player owns (and may trade).
/// The shop's catalogue and prices are set by the game server; players buy with their own on-chain Flakes,
/// in a transaction they sign (the server sponsors the gas). Flakes can't be withdrawn: no cash value.
module flurry::cosmetic;

use std::internal;
use std::string::String;
use sui::display_registry::{Self, DisplayCap, DisplayRegistry};
use sui::event;
use sui::package;
use sui::table::{Self, Table};
use flurry::town::{Self, AdminCap, GameCap, Town};

const EUnknownItem: u64 = 1;
const ESoldOut: u64 = 2;

public struct COSMETIC has drop {}

public struct Cosmetic has key, store {
    id: UID,
    /// "fur" or "acc"
    kind: String,
    /// fur hex ("8657da") or accessory tag ("halo")
    item: String,
    name: String,
    rarity: u8,
    image: String,
}

public struct Item has copy, drop, store {
    kind: String,
    item: String,
    name: String,
    rarity: u8,
    image: String,
    price: u64,
    /// 0 = unlimited
    stock: u64,
    sold: u64,
}

public struct Shop has key {
    id: UID,
    items: Table<String, Item>,
    sold: u64,
}

public struct Bought has copy, drop { player: address, sku: String, price: u64, cosmetic: ID }

fun init(otw: COSMETIC, ctx: &mut TxContext) {
    // the Publisher is kept for Kiosk transfer policies later (trading cosmetics)
    transfer::public_transfer(package::claim(otw, ctx), ctx.sender());
    transfer::share_object(new_shop(ctx));
}

/// Admin, once after publishing: how wallets and explorers show a cosmetic (Display V2).
public fun setup_display(registry: &mut DisplayRegistry, _: &AdminCap, ctx: &mut TxContext): DisplayCap<Cosmetic> {
    let (mut d, cap) = display_registry::new<Cosmetic>(registry, internal::permit(), ctx);
    d.set(&cap, b"name".to_string(), b"{name}".to_string());
    d.set(&cap, b"description".to_string(), b"Flurry Town cosmetic ({kind}: {item}). Wear it in town.".to_string());
    d.set(&cap, b"image_url".to_string(), b"{image}".to_string());
    d.share();
    cap
}

fun new_shop(ctx: &mut TxContext): Shop {
    Shop { id: object::new(ctx), items: table::new(ctx), sold: 0 }
}

/// Server: add or update a catalogue entry. `sku` is the shop key, e.g. "acc:halo" or "fur:8657da".
public fun stock(
    shop: &mut Shop,
    _: &GameCap,
    sku: String,
    kind: String,
    item: String,
    name: String,
    rarity: u8,
    image: String,
    price: u64,
    limit: u64,
) {
    if (shop.items.contains(sku)) {
        let it = shop.items.borrow_mut(sku);
        it.name = name;
        it.rarity = rarity;
        it.image = image;
        it.price = price;
        it.stock = limit;
    } else {
        shop.items.add(sku, Item { kind, item, name, rarity, image, price, stock: limit, sold: 0 });
    };
}

/// Player: buy a cosmetic with your own on-chain Flakes. Returns it so a transaction can send it on
/// (to the buyer, or into their kiosk).
public fun buy(town: &mut Town, shop: &mut Shop, sku: String, ctx: &mut TxContext): Cosmetic {
    assert!(shop.items.contains(sku), EUnknownItem);
    let it = shop.items.borrow_mut(sku);
    assert!(it.stock == 0 || it.sold < it.stock, ESoldOut);
    it.sold = it.sold + 1;
    let price = it.price;
    let c = Cosmetic {
        id: object::new(ctx),
        kind: it.kind,
        item: it.item,
        name: it.name,
        rarity: it.rarity,
        image: it.image,
    };
    shop.sold = shop.sold + 1;
    town::spend(town, ctx.sender(), price);
    event::emit(Bought { player: ctx.sender(), sku, price, cosmetic: object::id(&c) });
    c
}

/// Package-only: a prize (Lucky Igloo, missions) straight from the catalogue, free.
public(package) fun gift(shop: &mut Shop, sku: String, to: address, ctx: &mut TxContext) {
    assert!(shop.items.contains(sku), EUnknownItem);
    let it = shop.items.borrow(sku);
    let c = Cosmetic {
        id: object::new(ctx),
        kind: it.kind,
        item: it.item,
        name: it.name,
        rarity: it.rarity,
        image: it.image,
    };
    transfer::public_transfer(c, to);
}

/// Server: grant a catalogue cosmetic (mission rewards, events).
public fun grant(shop: &mut Shop, _: &GameCap, sku: String, to: address, ctx: &mut TxContext) {
    gift(shop, sku, to, ctx);
}

public fun price(shop: &Shop, sku: String): u64 {
    assert!(shop.items.contains(sku), EUnknownItem);
    shop.items.borrow(sku).price
}

public fun kind(c: &Cosmetic): String { c.kind }

public fun item(c: &Cosmetic): String { c.item }

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    transfer::share_object(new_shop(ctx));
}
