// Read-only Bluetooth SIG Heart Rate Service. No identifiers or measurements
// are persisted. A live value must never become a resting HR observation.
type Channel = EventTarget & {
  value?: DataView;
  startNotifications(): Promise<unknown>;
  stopNotifications(): Promise<unknown>;
};
type Server = {
  disconnect(): void;
  connect(): Promise<Server>;
  getPrimaryService(
    id: string,
  ): Promise<{ getCharacteristic(id: string): Promise<Channel> }>;
};
type Device = EventTarget & { gatt: Server };
type Bluetooth = {
  requestDevice(options: {
    filters: { services: string[] }[];
  }): Promise<Device>;
};
export function readPulse(data?: DataView) {
  if (!data || data.byteLength < 2) return null;
  const flags = data.getUint8(0);
  if (flags & 4 && !(flags & 2)) return null;
  const end = (flags & 1 ? 3 : 2) + (flags & 8 ? 2 : 0);
  if (
    data.byteLength < end ||
    (flags & 16 && (data.byteLength < end + 2 || (data.byteLength - end) % 2))
  )
    return null;
  const bpm = flags & 1 ? data.getUint16(1, true) : data.getUint8(1);
  return bpm || null;
}
export function livePulse(bluetooth?: Bluetooth) {
  let button: HTMLButtonElement | null = null,
    output: HTMLElement | null = null;
  let epoch = 0,
    device: Device | undefined,
    channel: Channel | undefined,
    busy = false;
  let last = 0,
    description = "Solo en directo · sin guardar",
    timer: ReturnType<typeof setTimeout> | undefined;
  function display() {
    if (!button || !output) return;
    button.textContent = busy
      ? "Cancelar"
      : device
        ? "Desconectar"
        : "Conectar pulsómetro";
    output.textContent =
      last && Date.now() - last > 10000 ? "Sin señal" : description;
  }
  function received() {
    const v = readPulse(channel?.value);
    last = Date.now();
    description = v === null ? "Sin lectura válida" : v + " lpm";
    display();
    clearTimeout(timer);
    timer = setTimeout(display, 10050);
  }
  function lost() {
    stop("Conexión perdida");
  }
  function stop(note = "Solo en directo · sin guardar") {
    ++epoch;
    clearTimeout(timer);
    busy = false;
    last = 0;
    device?.removeEventListener("gattserverdisconnected", lost);
    channel?.removeEventListener("characteristicvaluechanged", received);
    if (channel) void channel.stopNotifications().catch(() => {});
    device?.gatt?.disconnect();
    device = undefined;
    channel = undefined;
    description = note;
    display();
  }
  async function toggle() {
    if (device || busy) {
      stop();
      return;
    }
    if (!bluetooth) return;
    const generation = ++epoch;
    busy = true;
    description = "Elige un sensor que transmita pulso";
    display();
    try {
      const selected = await bluetooth.requestDevice({
        filters: [{ services: ["heart_rate"] }],
      });
      if (generation !== epoch) return;
      device = selected;
      selected.addEventListener("gattserverdisconnected", lost);
      const server = await selected.gatt.connect();
      if (generation !== epoch) {
        if (device !== selected) server.disconnect();
        return;
      }
      const service = await server.getPrimaryService("heart_rate");
      if (generation !== epoch) return;
      const input = await service.getCharacteristic("heart_rate_measurement");
      if (generation !== epoch) return;
      channel = input;
      input.addEventListener("characteristicvaluechanged", received);
      description = "Esperando pulso…";
      await input.startNotifications();
      if (generation !== epoch) return;
      busy = false;
      display();
    } catch (e) {
      if (generation === epoch)
        stop(
          (e as Error).name === "NotFoundError"
            ? "Sin sensor seleccionado"
            : "No se pudo conectar. Revisa Bluetooth y los permisos.",
        );
    }
  }
  function attach(root: HTMLElement | null) {
    if (!root) {
      stop();
      button = null;
      output = null;
      return;
    }
    button = root.querySelector("button");
    output = root.querySelector("output");
    if (!button || !output) return;
    if (!bluetooth) {
      button.hidden = true;
      output.textContent =
        "Sin Bluetooth web. Usa la importación de Salud desde Progreso.";
      return;
    }
    button.onclick = toggle;
    display();
  }
  return { attach, stop };
}
export const sensor = livePulse(
  (globalThis.navigator as Navigator & { bluetooth?: Bluetooth })?.bluetooth,
);
