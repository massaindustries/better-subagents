// better-subagents — mostra i subagent della sessione aperta nella barra laterale.
//
// Solo slot UI, nessuna logica custom, nessun keybind. Ogni riga mostra un
// indicatore di stato + il nome:
//   - spinner braille animato mentre il subagent lavora
//   - ○ quando e' in avvio / a riposo
// Click su una riga = naviga a quella sessione, come con le frecce + invio.
//
// Le righe seguono le dinamiche standard di OpenCode: un subagent compare quando e'
// attivo e sparisce appena finisce (status `idle`). Dati reattivi, niente stato custom.
//
// La lista vive in `sidebar.content`. OpenCode pero' nasconde la sidebar per ogni
// sessione con un `parentID` (i subagent). Il pannello agganciato (`session.panel`)
// non va bene: quando prende il focus chiude il composer. Quindi dentro un subagent
// rispecchio la lista in una barra a destra non focalizzabile (`position: absolute`
// nello slot `app`): resta visibile, il composer e la navigazione con le frecce
// restano intatti.

import { Plugin, usePlugin } from "@opencode/plugin/tui"
import { For, Show, createEffect, createMemo, createSignal, onCleanup } from "solid-js"

// --- Spinner braille condiviso -------------------------------------------------
// Un solo intervallo a livello di modulo, acceso solo finche' c'e' almeno una riga
// in lavorazione (ref-count). Ogni tick avanza un segnale condiviso: le righe a
// riposo non lo leggono, quindi non si ridisegnano.
const SPINNER_FRAMES = ["\u280b", "\u2819", "\u2839", "\u2838", "\u283c", "\u2834", "\u2826", "\u2827", "\u2807", "\u280f"]
const SPINNER_INTERVAL = 80

const [spinnerFrame, setSpinnerFrame] = createSignal(0)
let spinnerRefs = 0
let spinnerTimer: ReturnType<typeof setInterval> | undefined

function acquireSpinner() {
  spinnerRefs++
  if (spinnerTimer == null) {
    spinnerTimer = setInterval(
      () => setSpinnerFrame((frame) => (frame + 1) % SPINNER_FRAMES.length),
      SPINNER_INTERVAL,
    )
  }
}

function releaseSpinner() {
  spinnerRefs = Math.max(0, spinnerRefs - 1)
  if (spinnerRefs === 0 && spinnerTimer != null) {
    clearInterval(spinnerTimer)
    spinnerTimer = undefined
  }
}

// Lo status puo' arrivare come oggetto ({ type }) o come stringa, a seconda della build.
function statusType(status: unknown): string | undefined {
  if (status == null) return undefined
  if (typeof status === "string") return status
  const type = (status as { type?: unknown }).type
  return typeof type === "string" ? type : undefined
}

function isWorking(status: unknown): boolean {
  const type = statusType(status)
  return type === "busy" || type === "retry" || type === "running" || type === "working"
}

// "Finito" = status esplicitamente `idle`. Se lo status e' ignoto (subagent appena
// avviato, o build che non lo espone) la riga resta visibile: fail-safe in avanti.
function isFinished(status: unknown): boolean {
  return statusType(status) === "idle"
}

function SubagentRow(props: { id: string }) {
  const context = usePlugin()
  const title = createMemo(() => context.data.session.get(props.id)?.title || props.id)
  const working = createMemo(() => isWorking(context.data.session.status(props.id)))

  // Accende lo spinner solo mentre questa riga lavora; lo spegne quando finisce o
  // quando la riga viene smontata.
  createEffect(() => {
    if (working()) {
      acquireSpinner()
      onCleanup(releaseSpinner)
    }
  })

  const indicator = createMemo(() =>
    working() ? SPINNER_FRAMES[spinnerFrame()] + " " : "\u25cb ",
  )

  return (
    <box onMouseDown={() => context.ui.router.navigate({ type: "session", sessionID: props.id })}>
      <text>{indicator()}{title()}</text>
    </box>
  )
}

// Id dei subagent "vivi" della chat principale (root) della sessione data.
// Sempre la root, non la sessione aperta: cosi' la lista resta stabile mentre
// navighi tra i figli.
function subagentIDs(
  context: Pick<ReturnType<typeof usePlugin>, "data">,
  sessionID: string | undefined,
): string[] {
  if (!sessionID) return []
  const rootID = context.data.session.root(sessionID) ?? sessionID
  const family = context.data.session.family(rootID) ?? []
  return family.filter(
    (id) =>
      id !== rootID &&
      !!context.data.session.get(id) &&
      !isFinished(context.data.session.status(id)),
  )
}

function SubagentList(props: { sessionID: string }) {
  const context = usePlugin()
  const ids = createMemo(() => subagentIDs(context, props.sessionID))
  return (
    <Show when={ids().length > 0}>
      <box flexDirection="column">
        {/* Niente riga vuota sotto il titolo: in un terminale lo spazio e' a
            celle intere, quindi 1 riga era il massimo salto "piccolo" e 0 e' il
            minimo. Il primo subagent sta subito sotto la scritta. */}
        <text>
          <strong>Subagents</strong>
        </text>
        <For each={ids()}>{(id) => <SubagentRow id={id} />}</For>
      </box>
    </Show>
  )
}

// Barra a destra rispecchiata per i subagent: overlay assoluto ancorato al bordo
// destro, a tutta altezza, non focalizzabile. Compare solo dentro un subagent
// (sessione con `parentID`), dove la sidebar nativa non c'e'.
function SubagentBar() {
  const context = usePlugin()
  const sessionID = createMemo(() => {
    const route = context.ui.router.current()
    return route.type === "session" ? route.sessionID : undefined
  })
  const isSubagent = createMemo(() => {
    const id = sessionID()
    return !!id && !!context.data.session.get(id)?.parentID
  })
  const hasSubagents = createMemo(() => subagentIDs(context, sessionID()).length > 0)
  return (
    <Show when={isSubagent() && hasSubagents() ? sessionID() : undefined}>
      {(id) => (
        <box
          position="absolute"
          top={0}
          right={0}
          height="100%"
          width={40}
          zIndex={20}
          backgroundColor={context.theme.background.raised.base}
          border={["left"]}
          borderColor={context.theme.border.base}
          paddingLeft={1}
          paddingRight={1}
          paddingTop={1}
        >
          <SubagentList sessionID={id()} />
        </box>
      )}
    </Show>
  )
}

export default Plugin.define({
  id: "franc.better-subagents",
  setup(context) {
    const sidebar = context.ui.slot({
      append: "sidebar.content",
      render: ({ sessionID }) => <SubagentList sessionID={sessionID} />,
    })
    // Barra a destra dentro i subagent: la sidebar nativa sparisce li' sopra.
    const bar = context.ui.slot({
      append: "app",
      render: () => <SubagentBar />,
    })
    return () => {
      sidebar()
      bar()
    }
  },
})
