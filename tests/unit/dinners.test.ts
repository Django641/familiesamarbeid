import assert from "node:assert/strict";
import { test } from "node:test";

import { knownIngredients, suggestDinners, uniqueNames } from "@/lib/dinners";

const dinner = (day: string, title: string, ingredients: string[] = [], at_home: string[] = []) => ({ day, title, ingredients, at_home });

test("forslag: oftest brukt først, så sist brukt, uten dem som alt er planlagt", () => {
  const history = [
    dinner("2027-01-01", "Taco"),
    dinner("2027-01-08", "taco "),
    dinner("2027-01-05", "Laks"),
    dinner("2027-01-06", "Pizza"),
    dinner("2027-01-07", "Suppe"),
  ];
  assert.deepEqual(suggestDinners(history, ["suppe"]), ["taco ", "Pizza", "Laks"]);
});

test("varene fra sist gang retten ble handlet inn", () => {
  const history = [
    dinner("2027-01-01", "Taco", ["Lefser"]),
    dinner("2027-01-08", "TACO", ["Skjell", "Olje"], ["olje"]),
    dinner("2027-01-15", "Taco"),
  ];
  assert.deepEqual(knownIngredients(history, "taco"), [
    { name: "Skjell", basis: false },
    { name: "Olje", basis: true },
  ]);
  assert.equal(knownIngredients(history, "Laks"), null);
});

test("like varer slås sammen uansett store bokstaver, også ÆØÅ", () => {
  assert.deepEqual(uniqueNames(["Løk", " løk", "ØL", "", "Mais"], ["øl"]), ["Løk", "Mais"]);
});
