/** @odoo-module **/
// Copyright (c) 2026 Mentor GmbH, Am Hoppenhof 30a, 33104 Paderborn
// Caller ID - https://caller-id.app
// Published under the GNU Lesser General Public License v3.
//
// Webex Calling for Odoo - the service.
//
// HOW IT WORKS
// The Caller ID app inside Webex reports every call of the user (ringing,
// connected, ended) to Caller ID. This service asks Caller ID for those
// events every two seconds while the Odoo tab is visible, looks the number
// up in Odoo's OWN contacts and drives the caller window.
//
// WHAT ODOO LEARNS
// Number, direction and state of the connected user's own calls - nothing
// else. The key lives in this browser only (localStorage), never in the
// database, so a colleague's Odoo never sees your calls.

import { reactive } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { browser } from "@web/core/browser/browser";
import { user } from "@web/core/user";
import { tx } from "./callerid_texte";

export const PORTAL = "https://caller-id.app";
const PORTAL_ORIGINS = ["https://caller-id.app", "https://www.caller-id.app", "https://hausit-portal.de"];
const KEY = "callerid_webex_calling.verbindung";
const SPRACHEN = ["de", "en", "fr", "es", "it", "nl", "pt", "pl", "cs", "sk", "hr", "hu", "ro", "ru", "uk", "lt", "fi", "sq", "el", "da", "no", "sv", "tr"];

/** Last 8 digits - enough to find a number however it was typed in Odoo. */
function schwanz(nummer) {
    const ziffern = String(nummer || "").replace(/\D/g, "");
    return ziffern.slice(-8);
}

/** No usable number: withheld, "anonymous" or too short to look up. */
export function unterdrueckt(nummer) {
    return nurZiffern(nummer).length < 3;
}

function nurZiffern(s) {
    return String(s || "").replace(/\D/g, "");
}

/** Display form: +49 5251 123456 stays readable, nothing is guessed. */
export function anzeige(nummer) {
    const n = String(nummer || "");
    const mobil = /^\+49(1\d{2})(\d+)$/.exec(n); // German mobile: +49 176 32015280
    if (mobil) {
        return `+49 ${mobil[1]} ${mobil[2]}`;
    }
    const m = /^\+(\d{2})(\d{3,4})(\d+)$/.exec(n);
    return m ? `+${m[1]} ${m[2]} ${m[3]}` : n;
}

function sprache() {
    const lang = String((user.context && user.context.lang) || "en").slice(0, 2).toLowerCase();
    return SPRACHEN.includes(lang) ? lang : "en";
}

function lesen() {
    try {
        const roh = browser.localStorage.getItem(KEY);
        const v = roh ? JSON.parse(roh) : null;
        return v && /^[0-9a-f]{48}$/.test(v.token || "") ? v : null;
    } catch {
        return null;
    }
}

function schreiben(v) {
    try {
        if (v) {
            browser.localStorage.setItem(KEY, JSON.stringify(v));
        } else {
            browser.localStorage.removeItem(KEY);
        }
    } catch {
        // private mode: the connection then lasts for this tab only
    }
}

export const callerIdService = {
    dependencies: ["orm", "action", "notification"],

    start(env, { orm, action, notification }) {
        const state = reactive({
            verbunden: false,
            name: "",
            fehler: "",
            anruf: null, // {id, nummer, richtung, zustand, kontakte, laedt, zahlen}
        });

        let verbindung = lesen();
        let stand = -1;
        let timer = null;
        let ausblenden = null;
        let felder = null;
        const modelle = {};

        state.verbunden = !!verbindung;
        state.name = verbindung ? verbindung.name || "" : "";

        async function hatModell(name) {
            if (name in modelle) {
                return modelle[name];
            }
            try {
                // ir.model is readable for every internal user - and asking
                // it never raises an error dialog for a missing app.
                modelle[name] = (await orm.searchCount("ir.model", [["model", "=", name]])) > 0;
            } catch {
                modelle[name] = false;
            }
            return modelle[name];
        }

        async function partnerFelder() {
            if (felder) {
                return felder;
            }
            try {
                const f = await orm.call("res.partner", "fields_get", [], { attributes: ["type"] });
                felder = Object.keys(f);
            } catch {
                felder = ["phone"];
            }
            return felder;
        }

        /**
         * Find contacts for a number in Odoo's own data.
         * 1. phone_sanitized (E.164, stored by Odoo's phone validation) - exact.
         * 2. Otherwise candidates by the last four digits, compared on the
         *    last eight digits here - however the number was typed in.
         */
        /**
         * The number is on no contact: perhaps on a lead or opportunity that
         * has no contact yet (in practice the larger part of all numbers in a
         * CRM). Exact via phone_sanitized, which Odoo keeps for phone and mobile.
         */
        async function leadsSuchen(nummer) {
            if (unterdrueckt(nummer) || !(await hatModell("crm.lead"))) {
                return [];
            }
            try {
                return await orm.searchRead("crm.lead", [["phone_sanitized", "=", nummer]],
                    ["name", "type", "stage_id", "contact_name", "partner_name", "email_from"],
                    { limit: 3, order: "write_date desc" });
            } catch {
                return [];
            }
        }

        async function suchen(nummer) {
            if (unterdrueckt(nummer)) {
                return [];
            }
            const f = await partnerFelder();
            const lesbar = ["id", "display_name", "commercial_partner_id", "email", "phone", "is_company"];
            const tel = ["phone", "mobile"].filter((n) => f.includes(n));

            if (f.includes("phone_sanitized")) {
                const genau = await orm.searchRead("res.partner", [["phone_sanitized", "=", nummer]], lesbar, { limit: 5 });
                if (genau.length) {
                    return genau;
                }
            }

            const s = schwanz(nummer);
            if (s.length < 6 || !tel.length) {
                return [];
            }
            // The last four digits with any separators between them: "0162 322 60 49"
            // keeps a space inside "6049", a plain ilike on "6049" missed it (20.12.2026).
            const letzte4 = "%" + s.slice(-4).split("").join("%") + "%";
            const domain = tel.length === 2
                ? ["|", [tel[0], "=ilike", letzte4], [tel[1], "=ilike", letzte4]]
                : [[tel[0], "=ilike", letzte4]];
            const kandidaten = await orm.searchRead("res.partner", domain, lesbar.concat(tel), { limit: 80 });

            return kandidaten
                .filter((p) => tel.some((n) => nurZiffern(p[n]).endsWith(s)))
                .slice(0, 5);
        }

        // What the popup lists per area: the newest open records by name, so
        // the caller's matters are visible at a glance (GF 20.12.2026). Each
        // record opens with one click; "all" opens the filtered list.
        // helpdesk.ticket exists with Odoo Helpdesk (Enterprise) and the OCA
        // module helpdesk_mgmt; "open" = its stage is not folded, which both know.
        const ZEIGEN = 3;
        const BEREICHE = [
            {
                art: "leads", titel: "Leads", model: "crm.lead", felder: ["name", "stage_id"],
                domain: (f) => [["partner_id", "child_of", f], ["type", "=", "lead"]],
            },
            {
                art: "chancen", titel: "Opportunities", model: "crm.lead", felder: ["name", "stage_id", "expected_revenue"],
                domain: (f) => [["partner_id", "child_of", f], ["type", "=", "opportunity"], ["stage_id.is_won", "=", false]],
            },
            {
                art: "angebote", titel: "Quotations", model: "sale.order", felder: ["name", "amount_total", "currency_id", "state"],
                domain: (f) => [["partner_id", "child_of", f], ["state", "in", ["draft", "sent"]]],
            },
            {
                art: "tickets", titel: "Tickets", model: "helpdesk.ticket", felder: ["name", "stage_id"],
                domain: (f) => [["partner_id", "child_of", f], ["stage_id.fold", "=", false]],
            },
        ];

        function betrag(r) {
            try {
                const cur = r.currency_id && r.currency_id[1] ? r.currency_id[1] : "EUR";
                return new Intl.NumberFormat(user.lang ? user.lang.replace("_", "-") : undefined, { style: "currency", currency: cur }).format(r.amount_total || 0);
            } catch {
                return String(r.amount_total || 0);
            }
        }

        function zusatz(b, r) {
            if (b.art === "angebote") {
                return betrag(r);
            }
            return (r.stage_id && r.stage_id[1]) || "";
        }

        async function vorgaenge(kontakt) {
            const firma = (kontakt.commercial_partner_id && kontakt.commercial_partner_id[0]) || kontakt.id;
            const z = { firma, bereiche: [] };
            await Promise.all(BEREICHE.map(async (b) => {
                try {
                    if (!(await hatModell(b.model))) {
                        return;
                    }
                    const dom = b.domain(firma);
                    const [anzahl, zeilen] = await Promise.all([
                        orm.searchCount(b.model, dom),
                        orm.searchRead(b.model, dom, b.felder, { limit: ZEIGEN, order: "write_date desc" }),
                    ]);
                    if (anzahl > 0) {
                        z.bereiche.push({
                            art: b.art,
                            titel: tx(b.titel),
                            anzahl,
                            mehr: anzahl > zeilen.length,
                            eintraege: zeilen.map((r) => ({ id: r.id, name: r.name || "", info: zusatz(b, r) })),
                        });
                    }
                } catch {
                    // no access, or a model without these fields - the area is left out
                }
            }));
            z.bereiche.sort((x, y) => BEREICHE.findIndex((b) => b.art === x.art) - BEREICHE.findIndex((b) => b.art === y.art));
            z.fertig = true;
            return z;
        }

        function bereich(art) {
            return BEREICHE.find((b) => b.art === art);
        }

        /** The name a lead stands for: the person, else the company, else its title. */
        function leadName(l) {
            return l.contact_name || l.partner_name || l.name || "";
        }

        /** Opens one record from the popup. */
        function vorgang(art, id) {
            const b = art === "lead" ? { model: "crm.lead" } : bereich(art);
            if (!b) {
                return;
            }
            action.doAction({
                type: "ir.actions.act_window",
                res_model: b.model,
                res_id: id,
                views: [[false, "form"]],
                target: "current",
            });
        }

        /** Opens the whole filtered list of one area. */
        function liste(art) {
            const b = bereich(art);
            const a = state.anruf;
            if (!b || !a || !a.zahlen || !a.zahlen.firma) {
                return;
            }
            action.doAction({
                type: "ir.actions.act_window",
                name: tx(b.titel),
                res_model: b.model,
                views: [[false, "list"], [false, "form"]],
                domain: b.domain(a.zahlen.firma),
                target: "current",
            });
        }

        async function zeigen(e) {
            // Only incoming calls open the window: whoever dials out of Odoo
            // already has the record in front of them (GF 20.12.2026).
            if (e.richtung === "aus") {
                return;
            }
            if (ausblenden) {
                browser.clearTimeout(ausblenden);
                ausblenden = null;
            }

            const gleich = state.anruf && state.anruf.id === e.anruf;

            if (!gleich) {
                if (e.zustand === "beendet") {
                    return; // the end of a call we never showed
                }
                state.anruf = {
                    id: e.anruf,
                    nummer: e.nummer,
                    richtung: e.richtung,
                    zustand: e.zustand,
                    kontakte: [],
                    laedt: true,
                    zahlen: {},
                    gehalten: false,
                    tickets: false,
                    leads: [],
                    unterdrueckt: unterdrueckt(e.nummer),
                };
                hatModell("helpdesk.ticket").then((da) => {
                    if (state.anruf && state.anruf.id === e.anruf) {
                        state.anruf.tickets = da;
                    }
                }, () => {});
                try {
                    const k = await suchen(e.nummer);
                    if (state.anruf && state.anruf.id === e.anruf) {
                        // no contact: look at the leads before saying "unknown"
                        const l = k.length ? [] : await leadsSuchen(e.nummer);
                        if (!state.anruf || state.anruf.id !== e.anruf) {
                            return;
                        }
                        state.anruf.kontakte = k;
                        state.anruf.leads = l;
                        state.anruf.laedt = false;
                        if (k.length === 1) {
                            const z = await vorgaenge(k[0]);
                            // a new call may have come in while Odoo was answering
                            if (state.anruf && state.anruf.id === e.anruf) {
                                state.anruf.zahlen = z;
                            }
                        }
                    }
                } catch {
                    if (state.anruf) {
                        state.anruf.laedt = false;
                    }
                }
            } else {
                state.anruf.zustand = e.zustand;
            }

            if (e.zustand === "beendet") {
                ausblenden = browser.setTimeout(() => {
                    if (state.anruf && state.anruf.id === e.anruf && !state.anruf.gehalten) {
                        state.anruf = null;
                    }
                }, 20000);
            }
        }

        async function abfragen() {
            timer = null;
            if (!verbindung) {
                return;
            }
            let warte = 2;
            try {
                const r = await browser.fetch(`${PORTAL}/de/odoo-app/anrufe?nach=${stand}`, {
                    headers: { Authorization: `Bearer ${verbindung.token}` },
                    credentials: "omit",
                    cache: "no-store",
                });
                if (r.status === 401) {
                    trennenLokal();
                    notification.add(tx("Caller ID: the connection was ended. Connect again via the phone icon."), { type: "warning" });
                    return;
                }
                // Checkbox "Odoo" removed in Caller ID: the key rests, the
                // connection stays and works again once it is set (20.12.2026).
                if (r.status === 403) {
                    const d = await r.json().catch(() => ({}));
                    if (d && d.frei === false) {
                        state.fehler = tx("Odoo is not enabled for you in Caller ID. Your administrator sets the checkbox \"Odoo\" under Users.");
                        planen(60);
                        return;
                    }
                }
                if (r.ok) {
                    const d = await r.json();
                    state.fehler = "";
                    if (stand < 0) {
                        stand = d.stand || 0; // first call: only what happens from now on
                    } else {
                        for (const e of d.ereignisse || []) {
                            stand = Math.max(stand, e.id);
                            await zeigen(e);
                        }
                    }
                    warte = Math.max(1, Math.min(30, d.warte || 2));
                } else {
                    state.fehler = tx("Caller ID is not reachable right now.");
                    warte = 15;
                }
            } catch {
                state.fehler = tx("Caller ID is not reachable right now.");
                warte = 15;
            }
            planen(document.hidden ? Math.max(warte, 10) : warte);
        }

        function planen(sek) {
            if (timer) {
                browser.clearTimeout(timer);
            }
            if (verbindung) {
                timer = browser.setTimeout(abfragen, sek * 1000);
            }
        }

        function trennenLokal() {
            verbindung = null;
            schreiben(null);
            state.verbunden = false;
            state.name = "";
            state.anruf = null;
            stand = -1;
            if (timer) {
                browser.clearTimeout(timer);
                timer = null;
            }
        }

        /** Store the key we received - from the window or from the pick-up. */
        function uebernehmen(token, name) {
            verbindung = { token, name: String(name || "") };
            schreiben(verbindung);
            state.verbunden = true;
            state.name = verbindung.name;
            stand = -1;
            notification.add(tx("Connected with Caller ID. Odoo now shows who is calling."), { type: "success" });
            planen(0);
        }

        /**
         * Opens the Caller ID window. The key comes back on two ways, whichever
         * is first: postMessage from the window, or - if the browser cut the
         * link to the window (Cross-Origin-Opener-Policy) - picked up once from
         * Caller ID with the one-time id only this tab knows.
         */
        function verbinden() {
            const zustand = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
            const url = `${PORTAL}/${sprache()}/odoo-app/verbinden?herkunft=${encodeURIComponent(browser.location.origin)}&zustand=${zustand}`;
            const fenster = browser.open(url, "callerid_verbinden", "width=500,height=680");
            let fertig = false;
            const bis = Date.now() + 10 * 60 * 1000;

            const ende = () => {
                fertig = true;
                browser.removeEventListener("message", empfang);
            };

            const empfang = (ev) => {
                if (fertig || !PORTAL_ORIGINS.includes(ev.origin)) {
                    return;
                }
                const d = ev.data || {};
                if (d.typ !== "callerid-odoo-verbunden" || d.zustand !== zustand || !/^[0-9a-f]{48}$/.test(d.token || "")) {
                    return;
                }
                ende();
                uebernehmen(d.token, d.name);
            };
            browser.addEventListener("message", empfang);

            const abholen = async () => {
                if (fertig) {
                    return;
                }
                if (Date.now() > bis) {
                    ende();
                    return;
                }
                try {
                    const r = await browser.fetch(`${PORTAL}/de/odoo-app/abholen?zustand=${zustand}`, { credentials: "omit", cache: "no-store" });
                    const d = r.ok ? await r.json() : {};
                    if (!fertig && /^[0-9a-f]{48}$/.test(d.token || "")) {
                        ende();
                        uebernehmen(d.token, "");
                        return;
                    }
                } catch {
                    // try again
                }
                browser.setTimeout(abholen, 2500);
            };
            browser.setTimeout(abholen, 2500);

            if (!fenster) {
                notification.add(tx("Please allow pop-up windows for Odoo and try again."), { type: "warning" });
            }
        }

        async function trennen() {
            const v = verbindung;
            trennenLokal();
            if (v) {
                try {
                    await browser.fetch(`${PORTAL}/de/odoo-app/trennen`, {
                        method: "POST",
                        headers: { Authorization: `Bearer ${v.token}` },
                        credentials: "omit",
                    });
                } catch {
                    // the key is gone from this browser either way
                }
            }
        }

        function oeffnen(kontakt) {
            if (state.anruf) {
                state.anruf.gehalten = true;
            }
            action.doAction({
                type: "ir.actions.act_window",
                res_model: "res.partner",
                res_id: kontakt.id,
                views: [[false, "form"]],
                target: "current",
            });
        }

        function kontaktAnlegen() {
            const a = state.anruf;
            const nummer = a ? a.nummer : "";
            const ctx = { default_phone: anzeige(nummer) };
            const l = a && a.leads && a.leads[0];
            if (l) {
                // what the lead already knows, so nobody types it twice
                ctx.default_name = l.contact_name || l.partner_name || "";
                if (l.email_from) {
                    ctx.default_email = l.email_from;
                }
            }
            action.doAction({
                type: "ir.actions.act_window",
                res_model: "res.partner",
                views: [[false, "form"]],
                target: "current",
                context: ctx,
            });
        }

        async function chanceAnlegen() {
            if (!(await hatModell("crm.lead"))) {
                return;
            }
            const a = state.anruf;
            const k = a && a.kontakte.length === 1 ? a.kontakte[0] : null;
            const ctx = { default_phone: anzeige(a ? a.nummer : ""), default_type: "opportunity" };
            if (k) {
                ctx.default_partner_id = k.id;
            }
            ctx.default_name = k ? `${k.display_name}` : anzeige(a ? a.nummer : "");
            action.doAction({
                type: "ir.actions.act_window",
                res_model: "crm.lead",
                views: [[false, "form"]],
                target: "current",
                context: ctx,
            });
        }

        /** New helpdesk ticket for the caller: contact, phone and a subject filled in. */
        async function ticketAnlegen() {
            if (!(await hatModell("helpdesk.ticket"))) {
                return;
            }
            const a = state.anruf;
            const k = a && a.kontakte.length === 1 ? a.kontakte[0] : null;
            const tel = anzeige(a ? a.nummer : "");
            const ctx = { default_name: `${tx("Call from")} ${k ? k.display_name : tel}` };
            if (k) {
                ctx.default_partner_id = k.id;
            } else {
                ctx.default_partner_phone = tel;
            }
            action.doAction({
                type: "ir.actions.act_window",
                name: tx("New ticket"),
                res_model: "helpdesk.ticket",
                views: [[false, "form"]],
                target: "current",
                context: ctx,
            });
        }

        function schliessen() {
            state.anruf = null;
        }

        /**
         * One request to the WhatsApp chat of Caller ID (GF 20.12.2026) - the
         * same key as the calls, no second login. Returns {status, daten};
         * with datei: true the body comes back as a Blob (image, document).
         * 401 means the connection is gone: Odoo then forgets the key, exactly
         * like the call polling does.
         */
        async function chat(daten, { datei = false } = {}) {
            if (!verbindung) {
                return { status: 401, daten: null };
            }
            const r = await browser.fetch(`${PORTAL}/de/odoo-app/chat`, {
                method: "POST",
                headers: { Authorization: `Bearer ${verbindung.token}`, "Content-Type": "application/json" },
                credentials: "omit",
                cache: "no-store",
                body: JSON.stringify(daten),
            });
            if (r.status === 401) {
                trennenLokal();
                return { status: 401, daten: null };
            }
            if (datei && r.ok) {
                return { status: r.status, daten: await r.blob() };
            }
            let d = null;
            try {
                d = await r.json();
            } catch {
                d = null;
            }
            return { status: r.status, daten: d };
        }

        /**
         * Click on a phone number in Odoo: the call goes through Caller ID
         * (GF 20.12.2026) - the same way as the browser extension. Caller ID
         * checks the company's block list, then has the phone system dial, or
         * hands the number straight to the Webex app (webextel:), where the
         * Caller ID tile logs the call. Without a connection, Odoo behaves as
         * before.
         */
        function rueckfall(href) {
            browser.location.assign(href);
        }

        /**
         * How the number reaches the Webex app on this device.
         * Windows: tel: - Webex takes it as the calling app and dials. With
         * webextel: the Webex app on Windows only puts "tel:+49..." into its
         * field and does not dial (GF 20.12.2026, Windows PC).
         * Mac and phones: webextel: - on a Mac tel: opens Apple's own phone
         * app instead of Webex; webextel:<number> dials there (measured
         * 03.11.2026 with the Caller ID browser extension).
         */
        function webexSchema() {
            const ua = String((browser.navigator && browser.navigator.userAgent) || "");
            return /Windows/i.test(ua) && !/Windows Phone/i.test(ua) ? "tel:" : "webextel:";
        }

        async function waehlen(nummer, href) {
            let r;
            let d = null;
            try {
                r = await browser.fetch(`${PORTAL}/de/odoo-app/waehlen`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${verbindung.token}`, "Content-Type": "application/json" },
                    credentials: "omit",
                    cache: "no-store",
                    body: JSON.stringify({ nummer }),
                });
                d = await r.json();
            } catch {
                rueckfall(href); // Caller ID not reachable: the phone still works
                return;
            }
            if (r.status === 401) {
                trennenLokal();
                rueckfall(href);
                return;
            }
            if (d && d.ok) {
                notification.add(tx("Caller ID is setting up the call. Your phone rings first."), { type: "success" });
                return;
            }
            const grund = (d && d.grund) || "";
            if (grund === "gesperrt") {
                notification.add(tx("This number is on your company's block list and is not called."), { type: "danger" });
                return;
            }
            if (d && d.uebergabe === "webex" && d.ziel) {
                rueckfall(`${webexSchema()}${d.ziel}`);
                return;
            }
            if (grund === "nummer") {
                notification.add(tx("This number cannot be dialled."), { type: "warning" });
                return;
            }
            if (grund === "anlage") {
                notification.add(tx("The phone system did not set up the call."), { type: "warning" });
                return;
            }
            rueckfall(href);
        }

        document.addEventListener("click", (ev) => {
            if (!verbindung || ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) {
                return;
            }
            const a = ev.target && ev.target.closest ? ev.target.closest('a[href^="tel:"], a[href^="callto:"]') : null;
            if (!a) {
                return;
            }
            const href = a.getAttribute("href") || "";
            const nummer = decodeURIComponent(href.replace(/^[a-z]+:(\/\/)?/i, "")).trim();
            if (unterdrueckt(nummer)) {
                return;
            }
            ev.preventDefault();
            ev.stopPropagation();
            waehlen(nummer, href);
        }, true);

        // Back in the tab: ask at once instead of waiting for the slow timer.
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden && verbindung) {
                planen(0);
            }
        });

        if (verbindung) {
            planen(1);
        }

        return {
            state,
            verbinden,
            trennen,
            oeffnen,
            kontaktAnlegen,
            chanceAnlegen,
            liste,
            vorgang,
            leadName,
            ticketAnlegen,
            schliessen,
            hatModell,
            anzeige,
            suchen,
            chat,
            verbunden: () => !!verbindung,
        };
    },
};

registry.category("services").add("callerid_webex_calling", callerIdService);
