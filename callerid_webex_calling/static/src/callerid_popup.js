/** @odoo-module **/
// Copyright (c) 2026 Mentor GmbH, Am Hoppenhof 30a, 33104 Paderborn
// Caller ID - https://caller-id.app
// Published under the GNU Lesser General Public License v3.
//
// The caller window - bottom right, in every Odoo view.

import { Component, useState } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { tx } from "./callerid_texte";

export class CallerIdPopup extends Component {
    static template = "callerid_webex_calling.Popup";
    static props = {};

    setup() {
        this.tx = tx;
        this.dienst = useService("callerid_webex_calling");
        this.state = useState(this.dienst.state);
    }

    get anruf() {
        return this.state.anruf;
    }

    get kopf() {
        const a = this.anruf;
        const art = a.richtung === "aus" ? tx("Outgoing call") : tx("Incoming call");
        const zustand = {
            klingelt: a.richtung === "aus" ? tx("dialling") : tx("ringing"),
            verbunden: tx("connected"),
            beendet: tx("ended"),
        }[a.zustand] || "";
        return `${art} · ${zustand}`;
    }

    get nummer() {
        return this.dienst.anzeige(this.anruf.nummer);
    }

    get leadKopf() {
        const l = this.anruf.leads && this.anruf.leads[0];
        return l ? this.dienst.leadName(l) : "";
    }

    leadArt(l) {
        return l.type === "opportunity" ? tx("Opportunity") : tx("Lead");
    }

    get leadOeffnen() {
        const l = this.anruf.leads[0];
        return l && l.type === "opportunity" ? tx("Open opportunity") : tx("Open lead");
    }

    get einer() {
        return this.anruf.kontakte.length === 1 ? this.anruf.kontakte[0] : null;
    }

    firma(k) {
        const c = k.commercial_partner_id;
        return c && c[0] !== k.id ? c[1] : "";
    }

    oeffnen(k) {
        this.dienst.oeffnen(k);
    }

    anlegen() {
        this.dienst.kontaktAnlegen();
    }

    vorgang(art, id) {
        this.dienst.vorgang(art, id);
    }

    liste(art) {
        this.dienst.liste(art);
    }

    ticket() {
        this.dienst.ticketAnlegen();
    }

    chance() {
        this.dienst.chanceAnlegen();
    }

    halten() {
        this.anruf.gehalten = true;
    }

    schliessen() {
        this.dienst.schliessen();
    }
}

registry.category("main_components").add("callerid_webex_calling.Popup", { Component: CallerIdPopup });
