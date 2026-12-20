/** @odoo-module **/
// Copyright (c) 2026 Mentor GmbH, Am Hoppenhof 30a, 33104 Paderborn
// Caller ID - https://caller-id.app
// Published under the GNU Lesser General Public License v3.
//
// The WhatsApp chat of Caller ID inside Odoo Discuss - the service.
//
// WHERE THE MESSAGES LIVE
// In Caller ID, never in Odoo. Odoo asks Caller ID with the key of this app
// (one connection, no second login) and shows what Caller ID allows THIS
// user to see: assigned conversations only for the assignee and the
// management, unassigned ones for everyone with the chat. Caller ID decides,
// Odoo only displays.
//
// WHO SEES IT
// Only users whose company booked the chat in Caller ID AND who have the
// tick "Chat" in Caller ID's user list. For everyone else Caller ID answers
// 403 and the WhatsApp section simply does not appear.
//
// HOW NEW MESSAGES ARRIVE
// Like the Caller ID tile in Webex: a tiny signal file (a time stamp, no
// content) is checked every few seconds; the web server answers it without
// running any program. Only when it changes does Odoo ask for the counter
// and the list again. A full check runs once a minute as a safety net.

import { reactive } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { browser } from "@web/core/browser/browser";
import { tx } from "./callerid_texte";
import { PORTAL } from "./callerid_service";

const OFFEN_KEY = "callerid_webex_calling.wa_offen";
const SIGNAL_SEK = 3;
const VOLL_SEK = 60;
const AUS_SEK = 300;

/** A WhatsApp id that is not a phone number (Telegram "TG.…", BSUID). */
export function istKennung(n) {
    return !/^\+\d{6,}$/.test(String(n || ""));
}

export function initialen(text) {
    const t = String(text || "").trim();
    if (!t) {
        return "?";
    }
    if (/^\+/.test(t)) {
        return t.slice(0, 3);
    }
    const w = t.split(/\s+/).filter(Boolean);
    return ((w[0] || "")[0] + ((w[1] || "")[0] || "")).toUpperCase();
}

/** File -> base64 without the data: prefix. */
function base64(datei) {
    return new Promise((ok, fehl) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ""));
        r.onerror = () => fehl(r.error);
        r.readAsDataURL(datei);
    });
}

export const calleridWhatsAppService = {
    dependencies: ["callerid_webex_calling", "orm", "action", "notification"],

    start(env, { callerid_webex_calling: cid, orm, action, notification }) {
        const state = reactive({
            frei: false,          // Caller ID said: chat booked + tick "Chat"
            offen: 0,             // unread messages I may see
            stoerung: "",         // Caller ID not reachable - shown as a band, never silent
            liste: [],
            listeGeladen: false,
            listeLaedt: false,
            leitung: false,
            zustaendigDa: false,
            gespraechDa: false,
            filter: "alle",       // alle | mir | frei
            suche: "",
            aufgeklappt: browser.localStorage.getItem(OFFEN_KEY) !== "0",
            namen: {},            // nummer -> {id, name, firma} | null (not in Odoo)
            aktiv: false,         // the conversation pane replaces Discuss' content
            nummer: null,         // the open conversation
            g: null,              // its data
            neu: false,           // "new conversation" field open
            kurz: {},             // anruf-id -> short WhatsApp line for the caller window
            bausteine: null,
            kollegen: null,
        });

        let signalUrl = "";
        let signalStand = null;
        let signalTimer = null;
        let vollTimer = null;
        const bilder = {};        // message id -> object URL (loaded once)

        function anzeige(n) {
            return cid.anzeige(n);
        }

        /* ---------------------------------------------------------------- */
        /*  Counter, signal, list                                           */
        /* ---------------------------------------------------------------- */

        async function zaehler() {
            if (!cid.verbunden()) {
                state.frei = false;
                return;
            }
            try {
                const { status, daten } = await cid.chat({ tat: "zaehler" });
                if (status === 403 && daten && daten.chat === false) {
                    state.frei = false;
                    state.stoerung = "";
                    return;
                }
                if (status === 200 && daten) {
                    state.frei = true;
                    state.stoerung = "";
                    state.offen = daten.offen || 0;
                    signalUrl = daten.signal ? `${PORTAL}${daten.signal}` : "";
                    return;
                }
                if (status !== 401) {
                    state.stoerung = tx("Caller ID is not reachable right now. New WhatsApp messages appear as soon as the connection is back.");
                }
            } catch {
                if (state.frei) {
                    state.stoerung = tx("Caller ID is not reachable right now. New WhatsApp messages appear as soon as the connection is back.");
                }
            }
        }

        async function listeLaden() {
            if (!state.frei || state.listeLaedt) {
                return;
            }
            state.listeLaedt = true;
            try {
                const { status, daten } = await cid.chat({ tat: "liste" });
                if (status === 200 && daten) {
                    state.liste = daten.gespraeche || [];
                    state.offen = daten.offen || 0;
                    state.leitung = !!daten.leitung;
                    state.zustaendigDa = !!daten.zustaendigDa;
                    state.gespraechDa = !!daten.gespraechDa;
                    state.listeGeladen = true;
                    state.stoerung = "";
                    namenSuchen(state.liste.map((g) => g.nummer));
                } else if (status === 403) {
                    state.frei = false;
                }
            } catch {
                state.stoerung = tx("Caller ID is not reachable right now. New WhatsApp messages appear as soon as the connection is back.");
            } finally {
                state.listeLaedt = false;
            }
        }

        /**
         * The name comes from Odoo's OWN contacts - like for a call. One
         * query for the whole list (phone_sanitized is E.164, as Caller ID).
         */
        async function namenSuchen(nummern) {
            const fehlt = [...new Set(nummern)].filter((n) => !(n in state.namen) && !istKennung(n));
            if (!fehlt.length) {
                return;
            }
            let treffer = [];
            try {
                treffer = await orm.searchRead("res.partner", [["phone_sanitized", "in", fehlt]],
                    ["display_name", "commercial_partner_id", "phone_sanitized", "is_company"], { limit: 400 });
            } catch {
                treffer = [];
            }
            const je = {};
            for (const p of treffer) {
                // a person beats the company that shares the switchboard number
                if (!je[p.phone_sanitized] || (je[p.phone_sanitized].is_company && !p.is_company)) {
                    je[p.phone_sanitized] = p;
                }
            }
            for (const n of fehlt) {
                const p = je[n];
                const firma = p && p.commercial_partner_id && p.commercial_partner_id[0] !== p.id ? p.commercial_partner_id[1] : "";
                state.namen[n] = p ? { id: p.id, name: p.display_name, firma } : null;
            }
            // not found by phone_sanitized: the slower search by the last digits, only for the open one
            if (state.nummer && state.namen[state.nummer] === null) {
                einzelnSuchen(state.nummer);
            }
        }

        async function einzelnSuchen(n) {
            try {
                const k = await cid.suchen(n);
                if (k && k.length) {
                    const p = k[0];
                    const firma = p.commercial_partner_id && p.commercial_partner_id[0] !== p.id ? p.commercial_partner_id[1] : "";
                    state.namen[n] = { id: p.id, name: p.display_name, firma };
                }
            } catch {
                // stays unknown - number and WhatsApp name are shown
            }
        }

        function name(n, profil) {
            const k = state.namen[n];
            if (k) {
                return k.name;
            }
            return istKennung(n) ? (profil || n) : anzeige(n);
        }

        async function signalPruefen() {
            signalTimer = null;
            if (!state.frei || !signalUrl) {
                return planen();
            }
            try {
                const r = await browser.fetch(signalUrl, { credentials: "omit", cache: "no-cache" });
                if (r.ok) {
                    const t = await r.text();
                    if (signalStand !== null && t !== signalStand) {
                        await neuesDa();
                    }
                    signalStand = t;
                }
            } catch {
                // the full check once a minute catches up
            }
            planen();
        }

        async function neuesDa() {
            const vorher = state.offen;
            await zaehler();
            if (state.listeGeladen) {
                await listeLaden();
            }
            if (state.aktiv && state.nummer) {
                await verlaufLaden(state.nummer, { still: true });
            }
            if (state.offen > vorher && !(state.aktiv && document.hasFocus())) {
                notification.add(tx("New WhatsApp message"), { type: "info", sticky: false });
            }
        }

        function planen() {
            if (signalTimer) {
                browser.clearTimeout(signalTimer);
            }
            const sek = document.hidden ? 15 : SIGNAL_SEK;
            signalTimer = browser.setTimeout(signalPruefen, sek * 1000);
        }

        async function voll() {
            vollTimer = null;
            await zaehler();
            if (state.frei && state.listeGeladen) {
                await listeLaden();
            }
            // not connected yet: no request is made, so look again soon - the chat
            // appears right after "Connect with Caller ID", not five minutes later
            const sek = !cid.verbunden() ? 5 : state.frei ? VOLL_SEK : AUS_SEK;
            vollTimer = browser.setTimeout(voll, sek * 1000);
        }

        /* ---------------------------------------------------------------- */
        /*  One conversation                                                */
        /* ---------------------------------------------------------------- */

        async function oeffnen(nummer) {
            state.aktiv = true;
            state.neu = false;
            if (state.nummer !== nummer) {
                state.nummer = nummer;
                state.g = { laedt: true, verlauf: [] };
            }
            if (!(nummer in state.namen)) {
                namenSuchen([nummer]);
            } else if (state.namen[nummer] === null) {
                einzelnSuchen(nummer);
            }
            await verlaufLaden(nummer);
        }

        async function verlaufLaden(nummer, { still = false } = {}) {
            try {
                const { status, daten } = await cid.chat({ tat: "verlauf", nummer });
                if (state.nummer !== nummer) {
                    return;
                }
                if (status === 403) {
                    state.g = { fremd: true, grund: (daten && (daten.fehler || daten.meldung)) || "", verlauf: [] };
                    if (daten && daten.chat === false) {
                        state.frei = false;
                        state.aktiv = false;
                    }
                    return;
                }
                if (status !== 200 || !daten) {
                    if (!still) {
                        state.g = { ...(state.g || {}), laedt: false, fehler: tx("Caller ID is not reachable right now.") };
                    }
                    return;
                }
                const alt = state.g || {};
                state.g = { ...daten, laedt: false, entwurf: alt.entwurf || "", art: alt.art || "wa" };
                // the conversation is canonical in Caller ID's form ("0171…" -> "+49171…")
                if (daten.nummer && daten.nummer !== nummer) {
                    state.nummer = daten.nummer;
                }
                if (!daten.mitlesen && (daten.verlauf || []).some((m) => m.richtung === "ein" && !m.gelesen)) {
                    gelesen(state.nummer);
                }
            } catch {
                if (!still && state.nummer === nummer) {
                    state.g = { ...(state.g || {}), laedt: false, fehler: tx("Caller ID is not reachable right now.") };
                }
            }
        }

        async function gelesen(nummer) {
            try {
                const { status, daten } = await cid.chat({ tat: "gelesen", nummer });
                if (status === 200 && daten) {
                    state.offen = daten.offen || 0;
                    const z = state.liste.find((g) => g.nummer === nummer);
                    if (z && daten.markiert) {
                        z.offen = 0;
                    }
                }
            } catch {
                // the next check corrects the counter
            }
        }

        function lageUebernehmen(daten) {
            if (!state.g || !daten) {
                return;
            }
            for (const k of ["verlauf", "fenster", "zustaendig", "gespraech"]) {
                if (daten[k] !== undefined) {
                    state.g[k] = daten[k];
                }
            }
            if (daten.zustaendig) {
                state.g.mitlesen = !!(daten.zustaendig.an && daten.zustaendig.name && !daten.zustaendig.meins && !daten.zustaendig.antworten);
            }
        }

        async function tun(daten) {
            const nummer = state.nummer;
            try {
                const r = await cid.chat({ ...daten, nummer });
                if (r.status === 403 && r.daten && r.daten.fremd) {
                    state.g = { fremd: true, grund: r.daten.fehler || "", verlauf: [] };
                    return null;
                }
                if (r.status !== 200 || !r.daten) {
                    notification.add((r.daten && (r.daten.fehler || r.daten.meldung)) || tx("Caller ID is not reachable right now."), { type: "danger" });
                    return null;
                }
                if (state.nummer === nummer) {
                    lageUebernehmen(r.daten);
                }
                return r.daten;
            } catch {
                notification.add(tx("Caller ID is not reachable right now."), { type: "danger" });
                return null;
            }
        }

        async function senden(text) {
            const t = String(text || "").trim();
            if (!t || !state.g) {
                return false;
            }
            const notiz = state.g.art === "notiz";
            const d = await tun({ tat: notiz ? "notiz" : "senden", text: t });
            if (!d) {
                return false;
            }
            if (notiz ? !d.gespeichert : !d.gesendet) {
                notification.add(`${notiz ? tx("Note not saved") : tx("Not sent")}: ${d.grund || ""}`, { type: "danger", sticky: true });
                return false;
            }
            listeLaden();
            return true;
        }

        async function dateiSenden(datei, text) {
            if (!datei) {
                return false;
            }
            if (datei.size > 16 * 1024 * 1024) {
                notification.add(tx("The file is too large for WhatsApp (16 MB at most)."), { type: "warning" });
                return false;
            }
            const daten = await base64(datei);
            const d = await tun({ tat: "medium_senden", daten, name: datei.name, text: String(text || "") });
            if (!d) {
                return false;
            }
            if (!d.gesendet) {
                notification.add(`${tx("Not sent")}: ${d.grund || ""}`, { type: "danger", sticky: true });
                return false;
            }
            listeLaden();
            return true;
        }

        async function vorlagenLaden() {
            if (!state.g) {
                return;
            }
            state.g.vorlagen = { laedt: true };
            const d = await tun({ tat: "vorlagen" });
            if (state.g) {
                state.g.vorlagen = d ? { laedt: false, ok: !!d.ok, grund: d.grund || "", liste: d.vorlagen || [] } : { laedt: false, ok: false, grund: tx("Caller ID is not reachable right now.") };
            }
        }

        async function vorlageSenden(v, werte) {
            const d = await tun({ tat: "vorlage_senden", name: v.name, sprache: v.sprache, werte });
            if (!d) {
                return false;
            }
            if (!d.gesendet) {
                notification.add(`${tx("Not sent")}: ${d.grund || ""}`, { type: "danger", sticky: true });
                return false;
            }
            notification.add(tx("Template sent. As soon as the customer replies, you can write freely."), { type: "success" });
            listeLaden();
            return true;
        }

        async function uebernehmen() {
            await tun({ tat: "uebernehmen" });
            listeLaden();
        }

        async function abgeben() {
            await tun({ tat: "abgeben" });
            listeLaden();
        }

        async function kollegenLaden() {
            if (state.kollegen) {
                return state.kollegen;
            }
            try {
                const { status, daten } = await cid.chat({ tat: "kollegen" });
                state.kollegen = status === 200 && daten ? daten.kollegen || [] : [];
            } catch {
                state.kollegen = [];
            }
            return state.kollegen;
        }

        async function uebergeben(an) {
            const d = await tun({ tat: "uebergeben", an });
            if (d && d.ok) {
                notification.add(tx("Conversation handed over."), { type: "success" });
            } else if (d) {
                notification.add(d.grund || tx("The hand-over did not work."), { type: "warning" });
            }
            listeLaden();
        }

        /** an = true: done (a new customer message opens it again); false: open again. */
        async function erledigt(an = true) {
            const d = await tun({ tat: "erledigt", an });
            if (d && !d.ok) {
                notification.add(d.grund || "", { type: "warning" });
            }
            if (d && typeof d.offen === "number") {
                state.offen = d.offen;
            }
            if (d && d.ok && an) {
                notification.add(tx("Marked as done."), { type: "success" });
            }
            listeLaden();
        }

        async function bausteineLaden() {
            if (state.bausteine) {
                return state.bausteine;
            }
            try {
                const { status, daten } = await cid.chat({ tat: "bausteine" });
                state.bausteine = status === 200 && daten ? daten.bausteine || [] : [];
            } catch {
                state.bausteine = [];
            }
            return state.bausteine;
        }

        /** An image or document of one message, loaded once per id. */
        async function medium(id) {
            if (bilder[id]) {
                return bilder[id];
            }
            const { status, daten } = await cid.chat({ tat: "medien", id }, { datei: true });
            if (status !== 200 || !(daten instanceof Blob)) {
                return null;
            }
            bilder[id] = URL.createObjectURL(daten);
            return bilder[id];
        }

        /** Short line for the caller window: number of unread or "with X" - never content. */
        async function kurz(anrufId, nummer) {
            if (!state.frei || !nummer || state.kurz[anrufId]) {
                return;
            }
            state.kurz[anrufId] = { laedt: true };
            try {
                const { status, daten } = await cid.chat({ tat: "kurz", nummer });
                state.kurz[anrufId] = status === 200 && daten ? daten : { da: false };
            } catch {
                state.kurz[anrufId] = { da: false };
            }
        }

        function zuDialog(nummer) {
            const los = () => {
                if (nummer) {
                    oeffnen(nummer);
                } else {
                    state.aktiv = true;
                }
            };
            listeLaden();
            action.doAction("mail.action_discuss").then(los, los);
        }

        function aufklappen() {
            state.aufgeklappt = !state.aufgeklappt;
            browser.localStorage.setItem(OFFEN_KEY, state.aufgeklappt ? "1" : "0");
        }

        function schliessen() {
            state.aktiv = false;
        }

        function kontaktOeffnen() {
            const k = state.nummer && state.namen[state.nummer];
            if (!k) {
                return;
            }
            action.doAction({ type: "ir.actions.act_window", res_model: "res.partner", res_id: k.id, views: [[false, "form"]], target: "current" });
        }

        /** Unknown number: create the contact, number filled in, the WhatsApp name only as a suggestion. */
        function kontaktAnlegen() {
            const g = state.g || {};
            const ctx = { default_phone: anzeige(state.nummer) };
            if (g.profil) {
                ctx.default_name = g.profil;
            }
            action.doAction({ type: "ir.actions.act_window", res_model: "res.partner", views: [[false, "form"]], target: "new", context: ctx }, {
                onClose: () => {
                    delete state.namen[state.nummer];
                    namenSuchen([state.nummer]);
                },
            });
        }

        document.addEventListener("visibilitychange", () => {
            if (!document.hidden && state.frei) {
                planen();
            }
        });

        // Start: ask once, then the signal and the minute check take over.
        browser.setTimeout(voll, 1500);
        planen();

        return {
            state,
            anzeige,
            name,
            istKennung,
            initialen,
            listeLaden,
            oeffnen,
            verlaufLaden,
            senden,
            dateiSenden,
            vorlagenLaden,
            vorlageSenden,
            uebernehmen,
            abgeben,
            kollegenLaden,
            uebergeben,
            erledigt,
            bausteineLaden,
            medium,
            kurz,
            zuDialog,
            aufklappen,
            schliessen,
            kontaktOeffnen,
            kontaktAnlegen,
            zaehler,
        };
    },
};

registry.category("services").add("callerid_whatsapp", calleridWhatsAppService);
