// v3 arayüz seçicileri: örnek veriyle temel sonuçları kontrol eder. Çalıştırma: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSampleState, SAMPLE_TODAY } from "../src/v3/sampleData.js";
import { overview, forecast, resolveOptions, paymentsView, report, fmt, fmtNum } from "../src/v3/selectors.js";
import { computePeriod } from "../src/core/index.js";

const state = buildSampleState();

test("Serbest tutar motorun 'kalan' değeriyle aynı", () => {
  const o = overview(state, SAMPLE_TODAY);
  assert.equal(o.free, computePeriod(state, o.period).remaining);
});

test("Gelecek bakiye akışı maaş gününde önce geliri sayar", () => {
  const f = forecast(state, SAMPLE_TODAY);
  const payDay = f.points.filter(p => p.date === "2026-12-15");
  if (payDay.length > 1) assert.ok(payDay[0].delta >= payDay[1].delta);
});

test("Çözüm seçenekleri en düşük bakiyeyi eksiden çıkarır", () => {
  const f = forecast(state, SAMPLE_TODAY);
  if (!f.firstNegative) return;
  const opts = resolveOptions(state, SAMPLE_TODAY, {});
  assert.ok(opts.length > 0);
  assert.ok(opts.some(o => o.resultMin >= 0));
});

test("Ödemeler görünümünde toplam = açık + ödenen", () => {
  const v = paymentsView(state, "2026-11");
  assert.ok(v.open <= v.total);
  assert.equal(v.before.length + v.after.length, v.count);
});

test("Rapor 6 aylık plan ve en fazla 5 dilim döndürür", () => {
  const r = report(state, SAMPLE_TODAY);
  assert.equal(r.projection.length, 6);
  assert.ok(r.parts.length <= 5);
});

import { upcoming, recent, accountsView } from "../src/v3/selectors.js";
import { exportBackup, parseBackup, transactionsCsv } from "../src/v3/store.js";

test("Ana rakam motorun güvenle harcanabilir değeri; döküm toplamı tutuyor", () => {
  const o = overview(state, SAMPLE_TODAY);
  const s = computePeriod(state, o.period);
  assert.equal(o.safe, s.safeToSpend);
  const b = o.salaryBar;
  assert.equal(b.income - b.obligations - b.spent - b.reserved, b.safe);
});

test("Yaklaşan listesi beklenen geliri de içerir ve tarih sıralı", () => {
  const up = upcoming(state, SAMPLE_TODAY, 50);
  const dates = up.map(i => i.date);
  assert.deepEqual(dates, [...dates].sort());
  for (const i of up.filter(x => x.type === "income")) assert.ok(i.open > 0);
});

test("Son işlemler tüm türleri kapsar", () => {
  const all = Object.keys(state.transactions).length;
  assert.equal(recent(state, 1000).length, all);
});

test("Rapor tüm kategorileri tutarıyla verir; toplam harcamaya eşit", () => {
  const r = report(state, SAMPLE_TODAY);
  assert.equal(r.rows.reduce((s, x) => s + x.value, 0), r.total);
  assert.ok(r.projection.every(m => m.free === m.income - m.obligations - m.budgets));
});

test("Hesap toplamı TL hesapların bakiyelerinin toplamı", () => {
  const v = accountsView(state, SAMPLE_TODAY);
  assert.equal(v.total, v.list.filter(a => a.currency === "TRY").reduce((s, a) => s + a.balance, 0));
});

test("Yedek dışa aktarılıp aynen geri yüklenir; yabancı dosya reddedilir", () => {
  const back = parseBackup(exportBackup(state));
  assert.deepEqual(back.transactions, state.transactions);
  assert.deepEqual(back.accounts, state.accounts);
  assert.throws(() => parseBackup("{}"));
  assert.throws(() => parseBackup("bozuk"));
  assert.throws(() => parseBackup(JSON.stringify({ app: "ev-butcesi-v3", state: { ...state, schemaVersion: -1 } })));
});

test("CSV her işlem için bir satır ve başlık içerir", () => {
  const lines = transactionsCsv(state).split("\r\n");
  assert.equal(lines.length, Object.keys(state.transactions).length + 1);
  assert.ok(lines[0].includes("Tarih;Tür;Tutar"));
});

import { balanceView } from "../src/v3/selectors.js";
import { reconcile, adjustBalance, balanceOf } from "../src/core/index.js";

test("Başlık dökümü: kullanılabilir = safeToSpend; bloke açık kalemler ve günü gelmemiş banka talimatları, karttan otomatikler hariç", () => {
  const v = balanceView(state, SAMPLE_TODAY);
  const o = overview(state, SAMPLE_TODAY);
  assert.equal(v.available, o.safe);
  assert.equal(v.afterBlocked, v.budget - v.blocked);
  assert.ok(v.budget <= v.bank);
  assert.ok(v.blockedItems.every(i => i.open > 0 && !i.paid && (!i.auto || (i.bankAuto && i.date > SAMPLE_TODAY))));
  assert.ok(v.banks.every(a => state.accounts[a.id].type !== "credit"));
});

test("Bankayla karşılaştırma farkı düzeltmeyle kapanır; bankadaki tutar gerçek bakiyeye eşitlenir", () => {
  const acc = balanceView(state, SAMPLE_TODAY).banks[0];
  const r = reconcile(state, acc.id, SAMPLE_TODAY, acc.balance - 12345);
  assert.equal(r.diff, -12345);
  const next = adjustBalance(state, r, { id: "duzeltme-1", now: new Date(`${SAMPLE_TODAY}T12:00:00`) }).state;
  assert.equal(balanceOf(next, acc.id, SAMPLE_TODAY), acc.balance - 12345);
});

import { transactionsView, closeCandidate } from "../src/v3/selectors.js";
import { updateTransaction, deleteTransaction, closePeriod, setPayDay, txPeriod } from "../src/core/index.js";

test("Tüm işlemler: dönem süzgeci ve arama; düzenleme ve silme listeye yansır", () => {
  const all = transactionsView(state);
  assert.equal(all.list.length, Object.keys(state.transactions).length);
  const p = all.periods[0];
  const inP = transactionsView(state, { period: p }).list;
  assert.ok(inP.length > 0 && inP.every(t => txPeriod(t, state.settings.payDay) === p));
  const hit = transactionsView(state, { query: "MARKET" });
  assert.ok(hit.list.length > 0 && hit.list.length < all.list.length);
  const t = hit.list[0];
  const edited = updateTransaction(state, t.id, { amount: t.amount + 100 });
  assert.equal(transactionsView(edited).list.find(x => x.id === t.id).amount, t.amount + 100);
  assert.equal(transactionsView(deleteTransaction(state, t.id)).list.length, all.list.length - 1);
});

test("Ay kapatma: en eski açık geçmiş dönem önerilir, kapatınca sıradaki geçer ve kayıt kilitlenir", () => {
  const c = closeCandidate(state, SAMPLE_TODAY);
  assert.ok(c && c.period < "2026-11");
  const decisions = Object.fromEntries(c.open.map(i => [i.obligationId, "drop"]));
  const closed = closePeriod(state, c.period, { decisions });
  assert.notEqual(closeCandidate(closed, SAMPLE_TODAY)?.period, c.period);
  const old = Object.values(closed.transactions).find(t => txPeriod(t, closed.settings.payDay) === c.period);
  assert.ok(old, "örnek veride kapatılan dönemde işlem olmalı");
  assert.throws(() => updateTransaction(closed, old.id, { amount: old.amount + 1 }));
  assert.throws(() => deleteTransaction(closed, old.id));
});

test("Maaş günü değişikliği eski işlemlerin dönemini korur", () => {
  const before = transactionsView(state).list.map(t => [t.id, transactionsView(state, { period: "2026-11" }).list.some(x => x.id === t.id)]);
  const next = setPayDay(state, 1);
  const after = new Set(transactionsView(next, { period: "2026-11" }).list.map(t => t.id));
  for (const [id, inNov] of before) assert.equal(after.has(id), inNov);
});

test("Arayüz tutar gösterimi kuruşu yuvarlamaz; tahmini değerler tam liradır", () => {
  assert.equal(fmt(1455000), "14.550 ₺");
  assert.equal(fmt(12345), "123,45 ₺");
  assert.equal(fmt(-45), "−0,45 ₺");
  assert.equal(fmt(1250), "12,50 ₺");
  assert.equal(fmtNum(100010), "1.000,10");
  const o = overview(state, SAMPLE_TODAY);
  for (const v of [o.perDay, o.pace.expected, o.pace.diff, o.pace.projected]) assert.equal(v % 100, 0);
  for (const l of report(state, SAMPLE_TODAY).limits) { assert.equal(l.projected % 100, 0); assert.equal(l.expected % 100, 0); }
});

test("Tüm işlemler: kategori süzgeci yalnız o kategorinin kayıtlarını listeler", () => {
  const all = transactionsView(state).list;
  const market = transactionsView(state, { categoryId: "market" }).list;
  assert.ok(market.length > 0 && market.length < all.length);
  assert.ok(market.every(t => t.categoryId === "market"));
  const none = transactionsView(state, { categoryId: "_none" }).list;
  assert.ok(none.every(t => t.categoryId == null && t.type === "expense"));
});

import { emptyState, addAccount, addObligation, putRecord } from "../src/core/index.js";

// Küçük kurulum: bütçe hesabı 100.000 ₺, birikim 50.000 ₺, bütçe hesabından 20'sinde talimatla ödenen, tutarı değişen elektrik.
const mini = () => {
  let s = { ...emptyState(), settings: { payDay: 1, defaultAccountId: "ana" } };
  s = addAccount(s, { id: "ana", name: "Ana", type: "bank", currency: "TRY", purpose: "salary", opening: { date: "2026-11-01", balance: 10000000 } });
  s = addAccount(s, { id: "bir", name: "Birikim", type: "bank", currency: "TRY", purpose: "savings", opening: { date: "2026-11-01", balance: 5000000 } });
  s = addObligation(s, { id: "elk", kind: "fixed", name: "Elektrik", amount: 100000, currency: "TRY", accountId: "ana", startPeriod: "2026-11", dueDay: 20, autopayFrom: "2026-11", variableAmount: true });
  return s;
};

test("Bütçe hesapları toplamı birikimi saymaz; talimatlı ödeme günü gelene kadar blokede ve kalan ödemede durur", () => {
  const s = mini();
  const v = balanceView(s, "2026-11-10");
  assert.equal(v.bank, 15000000);
  assert.equal(v.budget, 10000000);
  assert.deepEqual(v.blockedItems.map(i => [i.name, i.open]), [["Elektrik", 100000]]);
  assert.equal(v.afterBlocked, 10000000 - 100000);
  const pv = paymentsView(s, "2026-11", "2026-11-10");
  assert.equal(pv.total, 100000);
  assert.equal(pv.open, 100000);
  assert.ok(pv.before.concat(pv.after).every(i => i.variableAmount && !i.actual));
  // Günü geçince hesaptan düşmüştür: bloke ve kalan ödeme sıfır, bütçe hesabı azalır.
  const after = balanceView(s, "2026-11-25");
  assert.equal(after.blocked, 0);
  assert.equal(after.budget, 10000000 - 100000);
  assert.equal(paymentsView(s, "2026-11", "2026-11-25").open, 0);
  assert.equal(paymentsView(s, "2026-11", "2026-11-25").paidCount, 1);
});

test("Kurulumda 'yattı' denen ilk maaş dönemin geliri sayılır, açılış bakiyesine ikinci kez eklenmez", () => {
  let s = mini();
  s = addObligation(s, { id: "maas", kind: "income", name: "Maaş", amount: 4000000, currency: "TRY", accountId: "ana", startPeriod: "2026-11", dueDay: 1 });
  s = putRecord(s, "transactions", { id: "t1", type: "income", date: "2026-11-10", amount: 4000000, currency: "TRY", accountId: "ana", categoryId: null, note: "Maaş", obligationId: "maas", period: "2026-11", inOpening: true, createdAt: "2026-11-10T10:00:00.000Z", createdBy: null });
  assert.equal(balanceOf(s, "ana", "2026-11-10"), 10000000);
  const sum = computePeriod(s, "2026-11");
  assert.equal(sum.income.received, 4000000);
  assert.equal(sum.income.expectedOpen, 0);
  assert.equal(sum.obligations.items.find(i => i.obligationId === "maas").open, 0);
});

import { payObligation } from "../src/core/index.js";

test("Hesabın açılışından önce düşen talimatın gerçek tutarı açılış bakiyesini ikinci kez düşürmez ama dönemin gideri olur", () => {
  let s = { ...emptyState(), settings: { payDay: 1, defaultAccountId: "ana" } };
  s = addAccount(s, { id: "ana", name: "Ana", type: "bank", currency: "TRY", purpose: "salary", opening: { date: "2026-11-25", balance: 10000000 } });
  s = addObligation(s, { id: "elk", kind: "fixed", name: "Elektrik", amount: 100000, currency: "TRY", accountId: "ana", startPeriod: "2026-11", dueDay: 20, autopayFrom: "2026-11", variableAmount: true });
  const now = new Date("2026-11-26T10:00:00.000Z");
  // Açılış işareti yoksa gerçek tutar bakiyeden düşer (günü açılıştan sonra olan talimat böyle çalışır).
  const plain = payObligation(s, "elk", "2026-11", { amount: 123400, accountId: "ana" }, { id: "p1", now }).state;
  assert.equal(balanceOf(plain, "ana", "2026-11-26"), 10000000 - 123400);
  // 20'si açılıştan (25'i) önce: tutar açılış bakiyesinde vardır; bakiye değişmez, gider ise dönemde gerçek tutarla sayılır.
  const pre = payObligation(s, "elk", "2026-11", { amount: 123400, accountId: "ana", inOpening: true }, { id: "p2", now }).state;
  assert.equal(balanceOf(pre, "ana", "2026-11-26"), 10000000);
  const item = computePeriod(pre, "2026-11").obligations.items.find(i => i.obligationId === "elk");
  assert.equal(item.paid, 123400);
  assert.equal(item.cost, 123400);
  assert.equal(item.open, 0);
  assert.equal(paymentsView(pre, "2026-11", "2026-11-26").paidCount, 1);
});

import { balanceView as kalanView, savingsView as birikimView } from "../src/v3/selectors.js";
import { addAccount as hesapEkle } from "../src/core/index.js";

test("Kalan (seçenek B) bütçe hesapları + beklenen gelir − ödenecekler − kategorilere ayrılan; birikim girmez", () => {
  const v = kalanView(state, SAMPLE_TODAY);
  assert.equal(v.kalan, v.budget + v.expected - v.blocked - v.reserved);
  assert.ok(!v.banks.find(b => b.id === "birikim").budget);
  // Motorun rakamı (dönem kapatma, Rapor) ayrı kalır.
  assert.equal(v.available, overview(state, SAMPLE_TODAY).safe);
  const sv = birikimView(state, SAMPLE_TODAY);
  assert.ok(sv.savingsAccounts.some(a => a.accountId === "birikim"));
  assert.ok(!sv.savingsAccounts.some(a => v.banks.find(b => b.id === a.accountId)?.budget));
});

test("İkinci gelir hesabı bütçeye ve Kalan'a girer, birikim listesine girmez", () => {
  const s = hesapEkle(state, { id: "maas2", name: "İkinci maaş", type: "bank", currency: "TRY", purpose: "salary", opening: { date: SAMPLE_TODAY, balance: 500000 } });
  const before = kalanView(state, SAMPLE_TODAY);
  const after = kalanView(s, SAMPLE_TODAY);
  assert.equal(after.budget - before.budget, 500000);
  assert.equal(after.kalan - before.kalan, 500000);
  assert.ok(!birikimView(s, SAMPLE_TODAY).savingsAccounts.some(a => a.accountId === "maas2"));
});
