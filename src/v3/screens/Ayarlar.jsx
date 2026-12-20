// Ayarlar (taslak C6): Apple Ayarlar düzeninde gruplu liste. Satırlar mevcut v3 çekmecelerini açar;
// hesap, kategori ve düzenli ödeme satırları düzenleme çekmecesini (TanimSheet) açar. Görünüm satırı temayı değiştirir.
// Metinler uygulamayı ilk kez kullanan kişiye yazılır: geliştirme sürümlerinden (v3, eski uygulama) söz edilmez.
import { useRef } from "react";
import { purposeOf } from "../setupGuide.js";
import { Tile, Icon } from "../components/ui.jsx";
import { balanceOf, amountFor, periodOf, payMethodsOf } from "../../core/index.js";
import { fmt, mainAccountId, savingsView } from "../selectors.js";
import { globalModeAt } from "./KartOdemeSheet.jsx";
import { TEST_TOOLS } from "../testTools.js";

const THEMES = [["system", "Sistem"], ["light", "Açık"], ["dark", "Koyu"]];
const KIND = { fixed: "Sabit ödeme", installment: "Taksit", debt: "Borç", income: "Gelir" };
const ACCOUNT_TYPE = { bank: "Banka hesabı", cash: "Nakit", credit: "Kredi kartı", debit: "Banka kartı", prepaid: "Ön ödemeli kart" };
const join = (...parts) => parts.filter(Boolean).join(" · ");
const byName = (a, b) => a.name.localeCompare(b.name, "tr");
// Tarafı seçilmemiş eski TL hesap bütçe hesabı sayılır (selectors.js isBudgetAccount); satırda bu durum yazılır.
const unsided = a => !purposeOf(a.purpose) && a.type !== "credit" && a.type !== "prepaid" && a.currency === "TRY";

function Row({ icon, color, title, sub, value, onClick, tint, danger, href }) {
  const body = (
    <>
      <Tile icon={icon} color={color} solid small />
      <span className="stack grow gap2" style={{ minWidth: 0 }}>
        <span className={`t-body${tint ? " c-blue" : danger ? " c-red" : ""}`}>{title}</span>
        {sub && <span className="t-meta">{sub}</span>}
      </span>
      {value != null && <span className="t-body c-2 num" style={{ whiteSpace: "nowrap" }}>{value}</span>}
      {(onClick || href) && <Icon name="chev" size={14} style={{ color: "var(--label3)", flex: "none" }} />}
    </>
  );
  const style = { minHeight: 52, padding: "10px 16px" };
  if (href) return <a className="li" href={href} style={{ ...style, color: "inherit", textDecoration: "none" }}>{body}</a>;
  if (onClick) return <button type="button" className="li" onClick={onClick} style={style}>{body}</button>;
  return <div className="li" style={style}>{body}</div>;
}

// Bulut satırı: durum, açıklama ve (gerekiyorsa) yapılacak iş.
// Giriş ve aile kurma çekmecesi (HesapSheet) buradan açılır.
function cloudRow(cloud = { status: "off" }, memberCount, open) {
  switch (cloud.status) {
    case "synced": return { title: "Aile hesabında eşitleniyor", sub: `${memberCount > 1 ? `${memberCount} üye · ` : ""}değişiklikler anında herkese yansır` };
    case "offline": return { title: "Çevrimdışı", sub: "Değişiklikler bu cihazda bekliyor; bağlantı gelince eşitlenir" };
    case "loading": return { title: "Bulut bağlanıyor…", sub: "Bu arada veriler bu cihazda saklanıyor" };
    case "signedOut": return { title: "Aile hesabına giriş yapın", sub: "Verileriniz tüm cihazlarınızda ve aile üyelerinizde eşitlenir", tint: true, onClick: () => open({ name: "login" }) };
    case "noFamily": return { title: "Aile hesabı kurun", sub: "Yeni aile oluşturun ya da davet koduyla katılın", tint: true, onClick: () => open({ name: "login" }) };
    case "needsUpload": return { title: "Bu cihazdaki veri buluta yüklenmedi", sub: "Özet ekranındaki uyarıdan aile hesabına yükleyin" };
    case "error": return { title: "Bulutla eşitlenemedi", sub: "Veriler bu cihazda saklanıyor; düzenli yedek alın", danger: true };
    default: return { title: "Örnek veri · buluta yazılmaz", sub: "Yalnız bu cihazda, gerçek veriden ayrı" };
  }
}

// kkPaylasim: uygulama kaydı paylaşım tercihi (true · false · null seçilmedi); oturum yoksa undefined, satır görünmez.
export default function Ayarlar({ state, today, open, theme, onTheme, backup, cloud, members = {}, onLogOut, kkPaylasim }) {
  const fileRef = useRef(null);
  const accounts = Object.values(state.accounts);
  const categories = Object.values(state.categories).filter(c => !c.archived).sort(byName);
  const archived = Object.values(state.categories).filter(c => c.archived).sort(byName);
  const obligations = Object.values(state.obligations).sort(byName);
  const period = periodOf(today, state.settings.payDay);
  const hasAccount = accounts.length > 0;
  const main = hasAccount ? mainAccountId(state) : null;
  const sv = hasAccount ? savingsView(state, today) : null;
  const nextTheme = () => onTheme(THEMES[(THEMES.findIndex(t => t[0] === theme) + 1) % THEMES.length][0]);
  const group = { "--inset": "58px" };

  return (
    <>
      <h1 className="t-title" style={{ margin: 0, padding: "0 4px" }}>Ayarlar</h1>

      <span className="t-cap">Dönem</span>
      <section className="list" style={group} aria-label="Dönem">
        <Row icon="cal" color="red" title="Maaş / ay döngüsü" value={`Her ayın ${state.settings.payDay}. günü`} onClick={() => open({ name: "payday" })} />
      </section>

      <span className="t-cap">Hesaplar ve kartlar</span>
      <section className="list" style={group} aria-label="Hesaplar ve kartlar">
        {accounts.map(a => (
          <Row key={a.id}
            icon={a.type === "credit" || a.type === "prepaid" ? "card" : a.type === "cash" ? "cash" : "wallet"}
            color={a.type === "credit" ? "pink" : a.type === "prepaid" ? "orange" : a.id === main ? "indigo" : a.type === "cash" ? "teal" : "blue"}
            title={a.name}
            sub={join(purposeOf(a.purpose)?.label || (unsided(a) ? `${ACCOUNT_TYPE[a.type]} · tarafı seçilmemiş, bütçeye giriyor` : ACCOUNT_TYPE[a.type]), a.currency !== "TRY" && a.currency, a.cutoffDay && `Kesim ${a.cutoffDay}`, a.paymentDay && `son ödeme ${a.paymentDay}`, state.settings.defaultAccountId === a.id && "Varsayılan")}
            value={a.currency === "TRY" ? fmt(balanceOf(state, a.id, today)) : null}
            onClick={() => open({ name: "accountEdit", id: a.id })} />
        ))}
        {accounts.some(a => a.type === "credit") && (
          <Row icon="card" color="pink" title="Kart ekstresi hangi bütçeden" sub="Genel varsayılan; kart bazında değiştirilebilir"
            value={globalModeAt(state, today) === "pay" ? "Ödendiği ay" : "Harcandığı ay"} onClick={() => open({ name: "cardmode" })} />
        )}
        {hasAccount && (
          <Row icon="card" color="blue" title="Harcamadaki ödeme seçenekleri" sub={payMethodsOf(state).map(m => m.name).join(" · ")}
            onClick={() => open({ name: "payMethods" })} />
        )}
        <Row icon="plus" color="blue" title="Hesap ekle" tint onClick={() => open({ name: "account" })} />
      </section>

      {hasAccount && (
        <>
          <span className="t-cap">Birikim ve hedefler</span>
          <section className="list" style={group} aria-label="Birikim ve hedefler">
            <Row icon="spark" color="green" title="Birikim, döviz ve altın" sub={sv.assets.missingRates.length ? `${sv.assets.missingRates.join(", ")} kuru eksik` : sv.savingsAccounts.length ? `${sv.savingsAccounts.length} hesap · kur girişi, al / sat` : "Birikim hesabı ekleyin, kur girin, döviz / altın alın"}
              value={sv.savingsAccounts.length ? fmt(sv.savingsTotal) : null} onClick={() => open({ name: "savings" })} />
            {sv.goals.map(g => (
              <Row key={g.goalId} icon={g.kind === "emergency" ? "alert" : "spark"} color={g.kind === "emergency" ? "red" : "green"} title={g.name}
                sub={g.reached ? "Hedefe ulaşıldı" : `%${g.percent} · ${fmt(g.left)} kaldı${g.monthlyNeeded != null && !g.overdue ? ` · ayda ${fmt(g.monthlyNeeded)}` : ""}`}
                value={fmt(g.target)} onClick={() => open({ name: "goal", id: g.goalId })} />
            ))}
            <Row icon="plus" color="green" title={sv.hasEmergency ? "Hedef ekle" : "Hedef ya da acil durum fonu ekle"} tint onClick={() => open({ name: "goal" })} />
          </section>
        </>
      )}

      <span className="t-cap">Kategoriler ve limitler</span>
      <section className="list" style={group} aria-label="Kategoriler">
        {categories.map(c => (
          <Row key={c.id} icon={c.icon || "tag"} color={c.color || "purple"} title={c.name}
            sub={c.keywords?.length ? `Tanıma: ${c.keywords.join(", ")}` : null} value={c.budget ? `${fmt(c.budget)} /ay` : null}
            onClick={() => open({ name: "categoryEdit", id: c.id })} />
        ))}
        <Row icon="plus" color="blue" title="Kategori ekle" tint onClick={() => open({ name: "category" })} />
      </section>
      {archived.length > 0 && (
        <details className="why" style={{ padding: "0 4px" }}>
          <summary className="t-sub">Arşivlenmiş kategoriler · {archived.length}</summary>
          <section className="list" style={group} aria-label="Arşivlenmiş kategoriler">
            {archived.map(c => (
              <Row key={c.id} icon={c.icon || "tag"} color="gray" title={c.name} sub="Arşivde · listelerde görünmez" onClick={() => open({ name: "categoryEdit", id: c.id })} />
            ))}
          </section>
        </details>
      )}

      <span className="t-cap">Düzenli ödemeler ve gelirler</span>
      <section className="list" style={group} aria-label="Düzenli ödemeler ve gelirler">
        {obligations.map(o => (
          <Row key={o.id} icon={o.icon || (o.kind === "income" ? "cash" : o.kind === "fixed" ? "repeat" : "card")}
            color={o.color || (o.kind === "income" ? "green" : o.kind === "fixed" ? "orange" : "teal")}
            title={o.name}
            sub={join(KIND[o.kind], state.accounts[o.accountId]?.name, o.count ? `${o.count} taksit` : o.dueDay && `Her ayın ${o.dueDay}. günü`, o.endPeriod && "Sonlandırıldı")}
            value={`${o.kind === "income" ? "+" : ""}${fmt(amountFor(o, period))}`}
            onClick={() => open({ name: "obligationEdit", id: o.id })} />
        ))}
        {hasAccount ? (
          <>
            <Row icon="plus" color="green" title="Maaş / gelir ekle" tint onClick={() => open({ name: "obligation", kind: "income" })} />
            <Row icon="plus" color="orange" title="Sabit ödeme ekle" tint onClick={() => open({ name: "obligation", kind: "fixed" })} />
            <Row icon="plus" color="teal" title="Taksitli alışveriş ekle" tint onClick={() => open({ name: "installment" })} />
          </>
        ) : (
          <p className="t-sub" style={{ margin: 0, padding: 16 }}>Düzenli ödeme eklemek için önce bir hesap ekleyin.</p>
        )}
      </section>

      <span className="t-cap">Veri ve görünüm</span>
      <section className="list" style={group} aria-label="Veri ve görünüm">
        <Row icon="moon" color="indigo" title="Görünüm" value={THEMES.find(t => t[0] === theme)?.[1]} onClick={nextTheme} />
        <Row icon="cloud" color="cyan" {...cloudRow(cloud, Object.keys(members).length, open)} />
        {kkPaylasim !== undefined && (
          <Row icon="alert" color="gray" title="Uygulama kaydını paylaş" sub="Hata olursa geliştiriciye gönderilir"
            value={kkPaylasim === true ? "Açık" : kkPaylasim === false ? "Kapalı" : "Seçilmedi"} onClick={() => open({ name: "kkPaylasim" })} />
        )}
        {cloud?.familyId && cloud.user && (
          <Row icon="people" color="indigo" title="Aile üyeleri"
            sub={cloud.current?.admin ? "Üye davet edin: davet kodu oluşturup gönderin" : "Hesabı kimlerle paylaştığınızı görün"}
            value={Object.keys(members).length || null} onClick={() => open({ name: "family" })} />
        )}
        {cloud?.user && (
          <Row icon="cal" color="orange" title="Kısa süreli bütçeler" sub="Kamp, tatil, gezi gibi; ev bütçesinden ayrı" onClick={() => open({ name: "events" })} />
        )}
        {backup && <>
          <Row icon="export" color="green" title="Yedek indir" sub="Tüm verileriniz tek dosyada (JSON)" onClick={backup.exportJson} />
          <Row icon="repeat" color="orange" title="Yedekten geri yükle" sub={cloud?.status === "synced" ? "v3 ya da eski uygulama yedeği; aile hesabındaki verinin yerine geçer, önce sorar" : "v3 ya da eski uygulama yedeği; bu cihazdaki verinin yerine geçer, önce sorar"} onClick={() => fileRef.current?.click()} />
          <Row icon="export" color="teal" title="İşlemleri CSV olarak indir" sub={`${Object.keys(state.transactions).length} işlem · Excel ve Numbers ile açılır`} onClick={backup.exportCsv} />
          <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-hidden="true" tabIndex={-1}
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) backup.restore(f); }} />
        </>}
        <Row icon="alert" color="red" title="Tüm verileri sil" sub={cloud?.status === "synced" ? "Aile hesabındaki tüm veriler silinir; önce sorar" : "Bu cihazdaki tüm veriler silinir; önce sorar"} danger onClick={() => open({ name: "reset" })} />
      </section>

      {cloud?.user && onLogOut && (
        <>
          <span className="t-cap">Hesap</span>
          <section className="list" style={group} aria-label="Hesap">
            {cloud.familyId && cloud.choose && (
              <Row icon="wallet" color="blue" title="Başka bütçeye geç" value={cloud.current?.name || null} onClick={() => cloud.choose(null)} />
            )}
            {cloud.familyId && cloud.current?.admin && (
              <Row icon="pencil" color="blue" title="Bütçenin adı" value={cloud.current.name || "Ad verin"} onClick={() => open({ name: "budgetName" })} />
            )}
            <Row icon="login" color="gray" title="Hesaptan çık" sub={cloud.user.email ? `${cloud.user.email} ile giriş yapıldı` : null} danger onClick={onLogOut} />
          </section>
        </>
      )}

      {TEST_TOOLS && (
        <>
          <span className="t-cap">Test</span>
          <section className="list" style={group} aria-label="Test">
            <Row icon="spark" color="gray" title="Test ekranları" sub="Ekranları örnek veriyle, baştan açın · yalnız test sürümünde görünür" href="/?test" />
            <Row icon="alert" color="gray" title="Geliştirici kipi açık"
              sub={kkPaylasim === true ? "Sorunsuz dakikaların kaydı da tutulur ve geliştiriciye gönderilir"
                : kkPaylasim === false ? "Sorunsuz dakikaların kaydı da tutulur. Paylaşım kapalı olduğundan cihazınızda kalır."
                : "Sorunsuz dakikaların kaydı da tutulur. Paylaşım seçilmediğinden cihazınızda kalır."} />
          </section>
        </>
      )}
    </>
  );
}
