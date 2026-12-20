/** @odoo-module **/
// Copyright (c) 2026 Mentor GmbH, Am Hoppenhof 30a, 33104 Paderborn
// Caller ID - https://caller-id.app
// Published under the GNU Lesser General Public License v3.
//
// The texts of the app, English and German.
//
// WHY NOT ODOO'S PO FILES: a module installed via "Apps > Import Module"
// (the only way on Odoo Online) keeps its files in the database, and Odoo
// does not read code translations from there. The app is meant to work the
// same in every installation, so it brings its texts along.

import { user } from "@web/core/user";

const DE = {
    "Incoming call": "Eingehender Anruf",
    "Outgoing call": "Ausgehender Anruf",
    "ringing": "klingelt",
    "dialling": "wählt",
    "connected": "verbunden",
    "ended": "beendet",
    "Looking up the number in Odoo…": "Nummer wird in Odoo gesucht …",
    "Open opportunities": "Offene Verkaufschancen",
    "Open quotations": "Offene Angebote",
    "Open tickets": "Offene Tickets",
    "Leads": "Leads",
    "Opportunities": "Verkaufschancen",
    "Quotations": "Angebote",
    "Tickets": "Tickets",
    "Show all": "Alle anzeigen",
    "No open matters": "Keine offenen Vorgänge",
    "Number withheld": "Rufnummer unterdrückt",
    "Known from the CRM, not yet a contact": "Aus dem CRM bekannt, noch kein Kontakt",
    "Lead": "Lead",
    "Opportunity": "Verkaufschance",
    "Open lead": "Lead öffnen",
    "Open opportunity": "Verkaufschance öffnen",
    "Loading leads, opportunities and tickets…": "Leads, Verkaufschancen und Tickets werden geladen …",
    "New ticket": "Neues Ticket",
    "Call from": "Anruf von",
    "Open contact": "Kontakt öffnen",
    "New opportunity": "Neue Verkaufschance",
    "Several contacts have this number:": "Mehrere Kontakte haben diese Nummer:",
    "Unknown number": "Unbekannte Nummer",
    "Create contact": "Kontakt anlegen",
    "Close": "Schließen",
    "Connected with Caller ID": "Mit Caller ID verbunden",
    "When Webex rings, Odoo shows who is calling. Every phone number in Odoo dials through Caller ID.":
        "Klingelt Webex, zeigt Odoo, wer anruft. Jede Rufnummer in Odoo wählt per Klick über Caller ID.",
    "Caller ID is setting up the call. Your phone rings first.":
        "Caller ID baut den Anruf auf. Zuerst klingelt Ihr Telefon.",
    "This number is on your company's block list and is not called.":
        "Diese Nummer steht auf der Sperrliste Ihres Unternehmens und wird nicht angerufen.",
    "This number cannot be dialled.": "Diese Nummer kann nicht gewählt werden.",
    "The phone system did not set up the call.": "Die Telefonanlage hat den Anruf nicht aufgebaut.",
    "Disconnect": "Trennen",
    "Connect once with your Caller ID account. Then Odoo shows who is calling the moment Webex rings.":
        "Einmal mit Ihrem Caller-ID-Zugang verbinden. Danach zeigt Odoo beim Klingeln in Webex sofort, wer anruft.",
    "Connect with Caller ID": "Mit Caller ID verbinden",
    "No account yet?": "Noch kein Zugang?",
    "Caller ID: the connection was ended. Connect again via the phone icon.":
        "Caller ID: Die Verbindung wurde beendet. Bitte über das Telefonsymbol neu verbinden.",
    "Caller ID is not reachable right now.": "Caller ID ist gerade nicht erreichbar.",
    "Connect again": "Neu verbinden",
    "Odoo is not enabled for you in Caller ID. Your administrator sets the checkbox \"Odoo\" under Users.": "Odoo ist für Sie in Caller ID nicht freigeschaltet. Ihre Verwaltung setzt unter „Benutzer“ das Häkchen „Odoo“.",
    "Connected with Caller ID. Odoo now shows who is calling.":
        "Mit Caller ID verbunden. Odoo zeigt ab jetzt, wer anruft.",
    "Please allow pop-up windows for Odoo and try again.":
        "Bitte Pop-up-Fenster für Odoo erlauben und erneut versuchen.",
    // WhatsApp chat in Odoo Discuss (GF 20.12.2026)
    "24-hour window closed": "24-Stunden-Fenster zu",
    "All": "Alle",
    "Automatic": "Automatisch",
    "Automatic reply": "Automatische Antwort",
    "Back": "Zurück",
    "Call": "Anrufen",
    "Caller ID is not reachable right now. New WhatsApp messages appear as soon as the connection is back.":
        "Caller ID ist gerade nicht erreichbar. Neue WhatsApp-Nachrichten erscheinen, sobald die Verbindung wieder steht.",
    "Caption (optional)": "Bildunterschrift (freiwillig)",
    "Choose a template": "Vorlage wählen",
    "Conversation handed over.": "Gespräch übergeben.",
    "Done": "Erledigt",
    "Enter sends · Shift+Enter new line": "Enter sendet · Umschalt+Enter neue Zeile",
    "Enter to open the conversation": "Enter öffnet das Gespräch",
    "Every conversation has someone responsible.": "Jedes Gespräch hat einen Zuständigen.",
    "File": "Datei",
    "Free": "Frei",
    "Free replies are possible within 24 hours of the customer’s last message.":
        "Frei antworten geht bis 24 Stunden nach der letzten Nachricht des Kunden.",
    "Hand over": "Übergeben",
    "Hand-over · team only": "Übergabe · nur fürs Team",
    "Image": "Bild",
    "Loading…": "Wird geladen …",
    "Mark the conversation as done. A new message from the customer opens it again.":
        "Gespräch als erledigt markieren. Schreibt der Kunde wieder, ist es erneut offen.",
    "Marked as done.": "Als erledigt markiert.",
    "Message": "Nachricht",
    "Name or phone number": "Name oder Rufnummer",
    "New WhatsApp conversation": "Neues WhatsApp-Gespräch",
    "New WhatsApp message": "Neue WhatsApp-Nachricht",
    "No WhatsApp conversation yet.": "Noch kein WhatsApp-Gespräch.",
    "No conversation is assigned to you.": "Ihnen ist kein Gespräch zugeordnet.",
    "No conversation matches.": "Kein Gespräch passt.",
    "No messages with this number yet. A new conversation starts with an approved template.":
        "Mit dieser Nummer gibt es noch keine Nachricht. Ein neues Gespräch beginnt mit einer freigegebenen Vorlage.",
    "No template can be sent right now.": "Gerade lässt sich keine Vorlage senden.",
    "No text blocks yet. They are maintained in the Caller ID portal.":
        "Noch keine Textbausteine. Sie werden im Caller-ID-Portal gepflegt.",
    "Nobody else has the chat.": "Sonst hat niemand den Chat.",
    "Not delivered": "Nicht zugestellt",
    "Not sent": "Nicht gesendet",
    "Note - only the team sees it": "Notiz – nur das Team sieht sie",
    "Note for the team": "Notiz fürs Team",
    "Note not saved": "Notiz nicht gespeichert",
    "Note · team only": "Notiz · nur fürs Team",
    "Open in Discuss": "In Dialog öffnen",
    "Please fill in every field.": "Bitte jedes Feld ausfüllen.",
    "Release (unassigned again)": "Freigeben (wieder ohne Zuständigen)",
    "Remove": "Entfernen",
    "Reopen": "Wieder öffnen",
    "Save note": "Notiz speichern",
    "Search WhatsApp": "WhatsApp durchsuchen",
    "Search or start: name or number": "Suchen oder beginnen: Name oder Nummer",
    "Send": "Senden",
    "Send again": "Erneut senden",
    "Send image or document": "Bild oder Dokument senden",
    "Send template": "Vorlage senden",
    "Take over": "Übernehmen",
    "Team": "Team",
    "Template": "Vorlage",
    "Template sent. As soon as the customer replies, you can write freely.":
        "Vorlage gesendet. Sobald der Kunde antwortet, können Sie frei schreiben.",
    "Text blocks": "Textbausteine",
    "The customer last wrote more than 24 hours ago. WhatsApp then only allows an approved template; as soon as the customer replies, you can write freely again.":
        "Der Kunde hat zuletzt vor mehr als 24 Stunden geschrieben. WhatsApp erlaubt dann nur eine freigegebene Vorlage; sobald er antwortet, können Sie wieder frei schreiben.",
    "The file is no longer available.": "Die Datei ist nicht mehr verfügbar.",
    "The file is too large for WhatsApp (16 MB at most).": "Die Datei ist zu groß für WhatsApp (höchstens 16 MB).",
    "The hand-over did not work.": "Die Übergabe hat nicht geklappt.",
    "This conversation is assigned to a colleague.": "Dieses Gespräch ist einem Kollegen zugeordnet.",
    "This message was deleted.": "Diese Nachricht wurde gelöscht.",
    "Today": "Heute",
    "Unassigned": "Ohne Zuständigen",
    "WhatsApp to": "WhatsApp an",
    "With": "Bei",
    "With me": "Bei mir",
    "Write a note for the team instead": "Stattdessen eine Notiz fürs Team schreiben",
    "Yesterday": "Gestern",
    "You": "Sie",
    "You are reading along. Only the person responsible replies to the customer - notes for the team are possible.":
        "Sie lesen mit. Dem Kunden antwortet nur der Zuständige – Notizen fürs Team gehen.",
    "delivered": "zugestellt",
    "done": "erledigt",
    "e.g.": "z. B.",
    "edited": "bearbeitet",
    "h": "Std.",
    "min": "Min.",
    "read": "gelesen",
    "reply window": "Antwortfenster",
    "sent": "gesendet",
    "unassigned": "ohne Zuständigen",
    "unread": "ungelesen",
    "unread WhatsApp messages": "ungelesene WhatsApp-Nachrichten",
    "via": "über",
    "with": "bei",
    "with me": "bei mir",
    "yesterday": "gestern",
};

function deutsch() {
    return String((user.context && user.context.lang) || "").toLowerCase().startsWith("de");
}

/** The text in the user's language: German for de_*, English otherwise. */
export function tx(text) {
    return deutsch() && DE[text] ? DE[text] : text;
}
