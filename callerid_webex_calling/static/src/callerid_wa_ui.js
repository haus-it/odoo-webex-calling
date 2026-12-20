/** @odoo-module **/
// Copyright (c) 2026 Mentor GmbH, Am Hoppenhof 30a, 33104 Paderborn
// Caller ID - https://caller-id.app
// Published under the GNU Lesser General Public License v3.
//
// The WhatsApp chat of Caller ID in Odoo Discuss - what the user sees:
//   * WaLeiste     the section "WhatsApp" in Discuss' sidebar
//   * WaGespraech  the conversation on the right, in Discuss' look
//   * WaSystray    the WhatsApp icon with the number of unread messages
// plus three small patches: Discuss shows the conversation, the mobile
// view gets a tab "WhatsApp", the caller window gets one WhatsApp line.

import { Component, onMounted, onPatched, useEffect, useExternalListener, useRef, useState } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { patch } from "@web/core/utils/patch";
import { discussSidebarItemsRegistry } from "@mail/core/public_web/discuss_sidebar";
import { Discuss } from "@mail/core/public_web/discuss";
import { MessagingMenu } from "@mail/core/public_web/messaging_menu";
import { CallerIdPopup } from "./callerid_popup";
import { tx } from "./callerid_texte";

/* ------------------------------------------------------------------ */
/*  Time                                                              */
/* ------------------------------------------------------------------ */

function datum(z) {
    // "2026-12-20 09:41:00" - Caller ID's local time, read as such
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(z || ""));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

function gleicherTag(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function uhr(z) {
    const d = datum(z);
    return d ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "";
}

/** List: 09:41 today, "yesterday", weekday this week, else 12.12. */
export function kurzZeit(z) {
    const d = datum(z);
    if (!d) {
        return "";
    }
    const heute = new Date();
    const gestern = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - 1);
    if (gleicherTag(d, heute)) {
        return uhr(z);
    }
    if (gleicherTag(d, gestern)) {
        return tx("yesterday");
    }
    return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.`;
}

function tagKopf(z) {
    const d = datum(z);
    if (!d) {
        return "";
    }
    const heute = new Date();
    const gestern = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - 1);
    if (gleicherTag(d, heute)) {
        return tx("Today");
    }
    if (gleicherTag(d, gestern)) {
        return tx("Yesterday");
    }
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** Rest of the 24-hour window in words. */
function restText(min) {
    if (min >= 90) {
        return `${Math.round(min / 60)} ${tx("h")}`;
    }
    return `${Math.max(1, min)} ${tx("min")}`;
}

/* ------------------------------------------------------------------ */
/*  The section in Discuss' sidebar                                    */
/* ------------------------------------------------------------------ */

export class WaLeiste extends Component {
    static template = "callerid_webex_calling.WaLeiste";
    static props = { mobil: { type: Boolean, optional: true } };

    setup() {
        this.tx = tx;
        this.kurzZeit = kurzZeit;
        this.wa = useService("callerid_whatsapp");
        this.s = useState(this.wa.state);
        this.store = useService("mail.store");
        this.feld = useRef("neu");
        this.lokal = useState({ eingabe: "", treffer: [], suchtAb: 0 });
        this.orm = useService("orm");
        onMounted(() => this.wa.listeLaden());
        // Another entry of the sidebar clicked: Discuss shows its own content again.
        useExternalListener(window, "click", (ev) => {
            const t = ev.target;
            if (!this.s.aktiv || !t || !t.closest) {
                return;
            }
            if (t.closest(".o_cid_wa")) {
                return;
            }
            if (t.closest(".o-mail-DiscussSidebar button, .o-mail-DiscussSidebar a, .o-mail-NotificationItem, .o-mail-MessagingMenu-tab")) {
                this.wa.schliessen();
            }
        }, { capture: true });
    }

    get kompakt() {
        return !this.props.mobil && this.store.discuss && this.store.discuss.isSidebarCompact;
    }

    get gespraeche() {
        const s = this.s;
        const q = s.suche.trim().toLowerCase();
        return s.liste.filter((g) => {
            if (s.filter === "mir" && !(g.bei && g.bei.meins)) {
                return false;
            }
            if (s.filter === "frei" && (g.bei || g.erledigt)) {
                return false;
            }
            if (!q) {
                return true;
            }
            const k = s.namen[g.nummer];
            const hay = [k && k.name, k && k.firma, g.profil, g.nummer, this.wa.anzeige(g.nummer)].join(" ").toLowerCase();
            return hay.includes(q) || hay.replace(/\s/g, "").includes(q.replace(/\s/g, ""));
        });
    }

    get ungelesen() {
        return this.s.liste.filter((g) => g.offen > 0).length;
    }

    titel(g) {
        return this.wa.name(g.nummer, g.profil);
    }

    unter(g) {
        const k = this.s.namen[g.nummer];
        const teile = [];
        if (k && k.firma) {
            teile.push(k.firma);
        } else if (!k && g.profil && !this.wa.istKennung(g.nummer)) {
            teile.push(`„${g.profil}“`);
        }
        if (g.erledigt) {
            teile.push(tx("done"));
        } else if (this.s.zustaendigDa) {
            if (!g.bei) {
                teile.push(tx("unassigned"));
            } else if (g.bei.meins) {
                teile.push(tx("with me"));
            } else if (g.bei.name) {
                teile.push(`${tx("with")} ${g.bei.name}`);
            }
        }
        return teile.join(" · ");
    }

    vorschau(g) {
        const t = String(g.text || "").replace(/\s+/g, " ");
        if (g.richtung === "aus") {
            return `${g.von_mir ? tx("You") : g.von || tx("Team")}: ${t}`;
        }
        return t;
    }

    /** Initials of the contact, else of the WhatsApp name - never "+49". */
    initialen(g) {
        const k = this.s.namen[g.nummer];
        return this.wa.initialen(k ? k.name : g.profil || this.titel(g));
    }

    oeffnen(g) {
        this.wa.oeffnen(g.nummer);
    }

    /** Compact sidebar: the list opens on the right, where there is room. */
    kompaktKlick() {
        this.s.nummer = null;
        this.s.aktiv = true;
    }

    filtern(f) {
        this.s.filter = f;
    }

    neu() {
        this.s.neu = !this.s.neu;
        this.lokal.eingabe = "";
        this.lokal.treffer = [];
        if (this.s.neu && !this.s.aufgeklappt) {
            this.wa.aufklappen();
        }
        setTimeout(() => this.feld.el && this.feld.el.focus(), 50);
    }

    /** Type a name or a number: contacts from Odoo with a phone, or the number itself. */
    async tippen(ev) {
        const q = ev.target.value;
        this.lokal.eingabe = q;
        const nr = ++this.lokal.suchtAb;
        if (q.trim().length < 2 || /^[+\d][\d\s/().-]*$/.test(q.trim())) {
            this.lokal.treffer = [];
            return;
        }
        try {
            const t = await this.orm.searchRead("res.partner",
                [["phone_sanitized", "!=", false], "|", ["name", "ilike", q], ["commercial_partner_id.name", "ilike", q]],
                ["display_name", "phone_sanitized", "commercial_partner_id"], { limit: 8 });
            if (nr === this.lokal.suchtAb) {
                this.lokal.treffer = t;
            }
        } catch {
            this.lokal.treffer = [];
        }
    }

    /** The one field: on mobile it filters the list until "+" is pressed. */
    eingabe(ev) {
        if (this.props.mobil && !this.s.neu) {
            this.s.suche = ev.target.value;
            return;
        }
        this.tippen(ev);
    }

    suchen(ev) {
        this.s.suche = ev.target.value;
    }

    taste(ev) {
        if (this.props.mobil && !this.s.neu) {
            return;
        }
        if (ev.key === "Enter") {
            ev.preventDefault();
            this.nummerStarten();
        } else if (ev.key === "Escape") {
            this.s.neu = false;
        }
    }

    nummerStarten() {
        const q = this.lokal.eingabe.trim();
        if (this.lokal.treffer.length === 1) {
            return this.kontaktStarten(this.lokal.treffer[0]);
        }
        if (/^[+\d][\d\s/().-]{4,}$/.test(q)) {
            this.wa.oeffnen(q);
        }
    }

    kontaktStarten(p) {
        this.s.namen[p.phone_sanitized] = {
            id: p.id,
            name: p.display_name,
            firma: p.commercial_partner_id && p.commercial_partner_id[0] !== p.id ? p.commercial_partner_id[1] : "",
        };
        this.wa.oeffnen(p.phone_sanitized);
    }
}

discussSidebarItemsRegistry.add("callerid_whatsapp", WaLeiste, { sequence: 40 });

/* ------------------------------------------------------------------ */
/*  The conversation                                                   */
/* ------------------------------------------------------------------ */

export class WaGespraech extends Component {
    static template = "callerid_webex_calling.WaGespraech";
    static components = { WaLeiste };
    static props = { mobil: { type: Boolean, optional: true } };

    setup() {
        this.tx = tx;
        this.uhr = uhr;
        this.wa = useService("callerid_whatsapp");
        this.s = useState(this.wa.state);
        this.verlaufRef = useRef("verlauf");
        this.textRef = useRef("text");
        this.dateiRef = useRef("datei");
        this.lokal = useState({ text: "", sendet: false, menue: "", werte: {}, vorlage: null, bilder: {}, datei: null });
        this.unten = true;
        // Newest message in view, like every messenger.
        useEffect(() => {
            const el = this.verlaufRef.el;
            if (el && this.unten) {
                el.scrollTop = el.scrollHeight;
            }
        }, () => [this.s.nummer, this.g && this.g.verlauf && this.g.verlauf.length]);
        onPatched(() => this.bilderLaden());
        onMounted(() => this.bilderLaden());
        // A different conversation: empty field, menus closed.
        useEffect(() => {
            this.lokal.text = "";
            this.lokal.menue = "";
            this.lokal.vorlage = null;
            this.lokal.werte = {};
            this.lokal.datei = null;
            this.unten = true;
        }, () => [this.s.nummer]);
        useExternalListener(window, "click", (ev) => {
            if (this.lokal.menue && !(ev.target.closest && ev.target.closest(".o_cid_wa_menue"))) {
                this.lokal.menue = "";
            }
        });
    }

    get g() {
        return this.s.g;
    }

    get kontakt() {
        return this.s.nummer ? this.s.namen[this.s.nummer] : null;
    }

    get titel() {
        return this.s.nummer ? this.wa.name(this.s.nummer, this.g && this.g.profil) : "";
    }

    get unterzeile() {
        const t = [];
        const k = this.kontakt;
        if (k && k.firma) {
            t.push(k.firma);
        }
        if (this.s.nummer && !this.wa.istKennung(this.s.nummer)) {
            if (k) {
                t.push(this.wa.anzeige(this.s.nummer));
            } else if (this.g && this.g.profil) {
                t.push(`„${this.g.profil}“`);
            }
        }
        if (this.g && this.g.ueber) {
            t.push(`${tx("via")} ${this.g.ueber}`);
        }
        return t.join(" · ");
    }

    get z() {
        return (this.g && this.g.zustaendig) || { an: false };
    }

    get chip() {
        const z = this.z;
        if (!z.an) {
            return null;
        }
        if (z.meins) {
            return { text: tx("With me"), art: "ich" };
        }
        if (!z.name) {
            return z.team ? { text: z.team, art: "" } : { text: tx("Unassigned"), art: "frei" };
        }
        return { text: `${tx("With")} ${z.name}`, art: "" };
    }

    /** Take over: free conversations, or the management for a colleague's one. */
    get kannUebernehmen() {
        const z = this.z;
        return z.an && !z.meins && (!z.name || this.s.leitung);
    }

    get kannUebergeben() {
        const z = this.z;
        return z.an && (z.meins || this.s.leitung);
    }

    /** May I write to the customer? Notes are always possible. */
    get istErledigt() {
        return !!(this.g && this.g.gespraech && this.g.gespraech.erledigt);
    }

    get darfAntworten() {
        const g = this.g;
        return !!g && !g.mitlesen && (!this.z.an || this.z.antworten !== false);
    }

    get fensterOffen() {
        return !!(this.g && this.g.fenster && this.g.fenster.offen);
    }

    get rest() {
        return this.g && this.g.fenster ? restText(this.g.fenster.restminuten || 0) : "";
    }

    get modus() {
        if (!this.darfAntworten) {
            return "notiz";
        }
        return (this.g && this.g.art) || "wa";
    }

    setzeModus(m) {
        if (this.g) {
            this.g.art = m;
        }
        setTimeout(() => this.textRef.el && this.textRef.el.focus(), 30);
    }

    /** Messages with day separators, in reading order. */
    get zeilen() {
        const aus = [];
        let tag = "";
        for (const m of (this.g && this.g.verlauf) || []) {
            if (m.art === "reaction") {
                continue;
            }
            const t = tagKopf(m.zeit);
            if (t && t !== tag) {
                aus.push({ trenner: t, m: null, key: `t${m.id}` });
                tag = t;
            }
            aus.push({ trenner: "", m, key: `m${m.id}` });
        }
        return aus;
    }

    wer(m) {
        if (m.richtung === "ein") {
            return this.titel;
        }
        if (m.art === "abwesend") {
            return tx("Automatic reply");
        }
        return m.von || tx("Team");
    }

    get kundeKuerzel() {
        const k = this.kontakt;
        return this.wa.initialen(k ? k.name : (this.g && this.g.profil) || this.titel);
    }

    avatar(m) {
        return m.richtung === "ein" ? this.kundeKuerzel : this.wa.initialen(this.wer(m));
    }

    text(m) {
        if (m.art === "geloescht") {
            return tx("This message was deleted.");
        }
        return m.medien ? String(m.text || "").replace(/^\[[^\]]*\]\s*/, "") : m.text;
    }

    haken(m) {
        if (m.richtung !== "aus" || m.zustand === "failed") {
            return "";
        }
        return { read: "✓✓", delivered: "✓✓", sent: "✓" }[m.zustand] || "";
    }

    hakenTitel(m) {
        return { read: tx("read"), delivered: tx("delivered"), sent: tx("sent") }[m.zustand] || "";
    }

    /** Image, voice message, video: shown right in the conversation. */
    abspielbar(m) {
        return !!m.medien && ["bild", "ton", "film"].includes(m.medien.anzeige);
    }

    async bilderLaden() {
        if (!this.g || !this.g.verlauf) {
            return;
        }
        for (const m of this.g.verlauf) {
            if (this.abspielbar(m) && !(m.medien.id in this.lokal.bilder)) {
                this.lokal.bilder[m.medien.id] = "";
                const url = await this.wa.medium(m.medien.id);
                this.lokal.bilder[m.medien.id] = url || "-";
            }
        }
    }

    async dateiOeffnen(m) {
        const url = await this.wa.medium(m.medien.id);
        if (url) {
            window.open(url, "_blank", "noopener");
        }
    }

    scrollen() {
        const el = this.verlaufRef.el;
        this.unten = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    }

    erneut(m) {
        this.lokal.text = m.text || "";
        this.setzeModus("wa");
    }

    /* ---- writing ---- */

    tippen(ev) {
        this.lokal.text = ev.target.value;
        // the field grows with the text, up to six lines
        const el = ev.target;
        el.style.height = "auto";
        el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    }

    dateiWeg() {
        this.lokal.datei = null;
    }

    wert(p, ev) {
        this.lokal.werte[p] = ev.target.value;
    }

    vorlageName(v) {
        return `${String(v.name || "").replace(/_/g, " ")} (${v.sprache})`;
    }

    async taste(ev) {
        if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
            ev.preventDefault();
            await this.senden();
        }
    }

    async senden() {
        if (this.lokal.sendet) {
            return;
        }
        this.lokal.sendet = true;
        this.unten = true;
        try {
            if (this.lokal.datei) {
                if (await this.wa.dateiSenden(this.lokal.datei, this.lokal.text)) {
                    this.lokal.datei = null;
                    this.lokal.text = "";
                }
                return;
            }
            if (this.g) {
                this.g.art = this.modus;
            }
            if (await this.wa.senden(this.lokal.text)) {
                this.lokal.text = "";
                if (this.textRef.el) {
                    this.textRef.el.style.height = "auto";
                }
            }
        } finally {
            this.lokal.sendet = false;
            this.textRef.el && this.textRef.el.focus();
        }
    }

    dateiWaehlen() {
        this.dateiRef.el && this.dateiRef.el.click();
    }

    dateiGewaehlt(ev) {
        const f = ev.target.files && ev.target.files[0];
        this.lokal.datei = f || null;
        ev.target.value = "";
    }

    async menue(art) {
        if (this.lokal.menue === art) {
            this.lokal.menue = "";
            return;
        }
        this.lokal.menue = art;
        if (art === "bausteine") {
            await this.wa.bausteineLaden();
        } else if (art === "uebergeben") {
            await this.wa.kollegenLaden();
        }
    }

    baustein(b) {
        const t = this.lokal.text;
        this.lokal.text = t ? `${t}${/\s$/.test(t) ? "" : " "}${b.text}` : b.text;
        this.lokal.menue = "";
        this.textRef.el && this.textRef.el.focus();
    }

    uebergeben(k) {
        this.lokal.menue = "";
        this.wa.uebergeben(k.id);
    }

    abgeben() {
        this.lokal.menue = "";
        this.wa.abgeben();
    }

    /* ---- templates ---- */

    async vorlagenZeigen() {
        await this.wa.vorlagenLaden();
        const v = this.g && this.g.vorlagen;
        const erste = v && v.ok ? (v.liste || []).find((x) => x.sendbar) : null;
        if (erste) {
            this.vorlageWaehlen(erste);
        }
    }

    get sendbareVorlagen() {
        const v = this.g && this.g.vorlagen;
        return v && v.ok ? (v.liste || []).filter((x) => x.sendbar) : [];
    }

    vorlageWaehlen(v) {
        this.lokal.vorlage = v;
        const werte = {};
        const k = this.kontakt;
        const name = k ? k.name : (this.g && this.g.profil) || "";
        const text = String(v.text || "");
        for (const p of v.platzhalter || []) {
            // the name comes from Odoo's contact: a named placeholder, or the
            // one right after a greeting ("Guten Tag {{1}}") - the rest is typed
            const vor = text.slice(0, Math.max(0, text.search(new RegExp(`\\{\\{\\s*${p}\\s*\\}\\}`))));
            const gruss = /(hallo|hello|hi|hey|moin|servus|guten (tag|morgen|abend)|liebe[rs]?|sehr geehrte[rs]?|dear|hola|estimad[oa]s?)[\s,]*$/i.test(vor);
            if (/^(name|vorname|kunde|kontakt)$/i.test(p)) {
                werte[p] = /^vorname$/i.test(p) ? name.split(/\s+/)[0] || "" : name;
            } else {
                werte[p] = gruss ? name : "";
            }
        }
        this.lokal.werte = werte;
    }

    vorlageNachName(ev) {
        const v = this.sendbareVorlagen.find((x) => `${x.name}|${x.sprache}` === ev.target.value);
        if (v) {
            this.vorlageWaehlen(v);
        }
    }

    get vorschau() {
        const v = this.lokal.vorlage;
        if (!v) {
            return "";
        }
        return String(v.text || "").replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/g, (m, p) => (this.lokal.werte[p] || "").trim() || m);
    }

    get vorlageFehlt() {
        const v = this.lokal.vorlage;
        return !v || (v.platzhalter || []).some((p) => !(this.lokal.werte[p] || "").trim());
    }

    async vorlageSenden() {
        if (this.vorlageFehlt || this.lokal.sendet) {
            return;
        }
        this.lokal.sendet = true;
        try {
            if (await this.wa.vorlageSenden(this.lokal.vorlage, this.lokal.werte)) {
                this.lokal.vorlage = null;
                this.lokal.werte = {};
            }
        } finally {
            this.lokal.sendet = false;
        }
    }

    zurueck() {
        this.wa.schliessen();
    }
}

/* ------------------------------------------------------------------ */
/*  Top bar icon                                                       */
/* ------------------------------------------------------------------ */

export class WaSystray extends Component {
    static template = "callerid_webex_calling.WaSystray";
    static props = {};

    setup() {
        this.tx = tx;
        this.wa = useService("callerid_whatsapp");
        this.s = useState(this.wa.state);
    }

    klick() {
        // straight to the oldest unread conversation, else to the list
        const ungelesen = this.s.liste.filter((g) => g.offen > 0);
        this.wa.zuDialog(ungelesen.length ? ungelesen[ungelesen.length - 1].nummer : null);
    }
}

registry.category("systray").add("callerid_webex_calling.WaSystray", { Component: WaSystray }, { sequence: 26 });

/* ------------------------------------------------------------------ */
/*  Patches                                                            */
/* ------------------------------------------------------------------ */

Discuss.components = { ...Discuss.components, WaGespraech };
patch(Discuss.prototype, {
    setup() {
        super.setup(...arguments);
        this.callerWa = useState(useService("callerid_whatsapp").state);
    },
});

MessagingMenu.components = { ...MessagingMenu.components, WaLeiste, WaGespraech };
patch(MessagingMenu.prototype, {
    setup() {
        super.setup(...arguments);
        this.callerWa = useState(useService("callerid_whatsapp").state);
    },
    get _tabs() {
        const t = super._tabs;
        if (this.callerWa && this.callerWa.frei) {
            t.push({
                counter: this.callerWa.liste.filter((g) => g.offen > 0).length || (this.callerWa.offen ? 1 : 0),
                icon: "fa fa-whatsapp",
                id: "callerid_wa",
                label: "WhatsApp",
                sequence: 50,
            });
        }
        return t;
    },
});

patch(CallerIdPopup.prototype, {
    setup() {
        super.setup(...arguments);
        this.wa = useService("callerid_whatsapp");
        this.waState = useState(this.wa.state);
        useEffect((id, nummer, frei) => {
            if (id && nummer && frei) {
                this.wa.kurz(id, nummer);
            }
        }, () => [this.state.anruf && this.state.anruf.id, this.state.anruf && this.state.anruf.nummer, this.waState.frei]);
    },
    get waKurz() {
        const a = this.state.anruf;
        const k = a ? this.waState.kurz[a.id] : null;
        return k && k.da ? k : null;
    },
    get waZeile() {
        const k = this.waKurz;
        if (!k) {
            return "";
        }
        if (!k.darf) {
            return `WhatsApp ${tx("with")} ${k.bei}`;
        }
        const teile = ["WhatsApp"];
        if (k.offen) {
            teile.push(`${k.offen} ${tx("unread")}`);
        }
        if (k.meins) {
            teile.push(tx("with me"));
        } else if (k.bei) {
            teile.push(`${tx("with")} ${k.bei}`);
        } else if (k.frei) {
            teile.push(tx("unassigned"));
        }
        return teile.join(" · ");
    },
    waOeffnen() {
        const k = this.waKurz;
        if (k && k.darf) {
            this.halten();
            this.wa.zuDialog(k.nummer);
        }
    },
});
