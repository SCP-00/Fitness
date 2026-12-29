import SwiftUI
import UniformTypeIdentifiers
import UIKit

@main
struct OptiGainApp: App {
    var body: some Scene { WindowGroup { TrainingView().tint(Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? UIColor.systemMint : UIColor(red: 0.0, green: 0.38, blue: 0.32, alpha: 1)
    })) } }
}

private struct Draft: Codable {
    var rows: [Entry] = []
    var until = Date.distantPast
}

private func today() -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: Date())
}

private func draftURL(_ id: String) throws -> URL {
    let dir = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                           appropriateFor: nil, create: true)
    return dir.appendingPathComponent(id + ".draft")
}

private struct TrainingView: View {
    @State private var demo = false
    @State private var importing = false
    @State private var planData: Data?
    @State private var password = ""
    @State private var plan: Ticket?
    @State private var draft = Draft()
    @State private var busy = false
    @State private var message = ""
    @State private var exported: URL?
    @State private var closing = false
    @Environment(\.scenePhase) private var phase

    var body: some View {
        NavigationStack {
            List {
                if let ticket = plan {
                    workout(ticket)
                } else {
                    Section {
                        Button("Probar una sesión de ejemplo") {
                            do {
                                let data = Data("""
                                {"location":"home","id":"00000000-0000-4000-8000-000000000000","day":"\(today())","slots":[
                                {"id":"pullup","name":"Dominadas","cue":"Ejemplo de registro con barra.","sets":3,"reps":5,"rest":150,"grams":0,"choices":[[0,"Peso corporal"]],"unloading":false},
                                {"id":"dbcalf","name":"Gemelos con mancuernas","cue":"Prueba la opción de agarre si la serie termina por los antebrazos.","sets":2,"reps":12,"rest":90,"grams":5000,"choices":[[5000,"5 kg por mano"],[7500,"7,5 kg por mano"]],"unloading":false}]}
                                """.utf8)
                                let sample = try JSONDecoder().decode(Ticket.self, from:data)
                                try sample.validate()
                                demo = true
                                draft = Draft()
                                plan = sample
                                password = ""
                            } catch { message = "Ejemplo no disponible." }
                        }
                        Text("Prueba los controles sin guardar ni exportar datos.").font(.footnote)
                    }
                    Section("Entrena sin conexión") {
                        Label("Tu plan del PC, en el gimnasio", systemImage: "figure.strengthtraining.traditional")
                            .font(.title2.bold())
                        Text("Exporta el día de fuerza desde Agenda y elige OptiGain para iPhone. Para retomar una sesión, abre el mismo archivo.")
                        Button(planData == nil ? "Elegir archivo .ogplan" : "Cambiar archivo") { importing = true }
                        if planData != nil {
                            SecureField("Contraseña de la sesión", text: $password)
                            Button("Abrir sesión", action: unlock).disabled(password.utf16.count < 12)
                        }
                    }
                    Section("Opcional") {
                        NavigationLink {
                            HealthSummary()
                        } label: {
                            Label("Salud y descanso", systemImage: "heart.text.square")
                        }
                    }
                }
                if busy { ProgressView("Procesando…") }
            }
            .disabled(busy)
            .navigationTitle("OptiGain")
            .toolbar {
                if plan != nil {
                    Button("Cerrar") { closing = true }.disabled(busy)
                }
            }
            .confirmationDialog(demo ? "¿Salir del ejemplo?" : "Para volver, abre el mismo plan con tu contraseña.", isPresented: $closing) {
                Button(demo ? "Salir y descartar ejemplo" : "Cerrar y conservar borrador") {
                    demo = false
                    plan = nil
                    planData = nil
                    exported = nil
                    draft = Draft()
                    password = ""
                }
            }
            .alert("OptiGain", isPresented: Binding(get: { !message.isEmpty },set: { if !$0 { message = "" } })) {
                Button("Entendido") { message = "" }
            } message: { Text(message) }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.data]) { result in
                do {
                    let url = try result.get()
                    let scoped = url.startAccessingSecurityScopedResource()
                    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                    let handle = try FileHandle(forReadingFrom: url)
                    defer { try? handle.close() }
                    guard let data = try handle.read(upToCount: 1_000_001), data.count <= 1_000_000,
                          data.prefix(4) == Data("FBB1".utf8) else { throw TransferError.invalid }
                    planData = data
                    password = ""
                } catch { message = "Selecciona un plan cifrado de OptiGain." }
            }
        }
        .privacySensitive()
        .overlay { if phase != .active { Color.black.ignoresSafeArea() } }
    }

    @ViewBuilder func workout(_ ticket: Ticket) -> some View {
        let count = draft.rows.filter { !$0.warm }.count
        let goal = ticket.slots.reduce(0) { $0 + $1.sets }
        Section(demo ? "Ejemplo · sin guardar" : ticket.day) {
            Text("\(count) de \(goal) series efectivas").font(.headline)
            ProgressView(value: Double(count), total: Double(goal))
            TimelineView(.periodic(from: .now, by: 1)) { clock in
                let left = Int(ceil(draft.until.timeIntervalSince(clock.date)))
                if left > 0 {
                    Text("Descanso · \(left) s").font(.title2.monospacedDigit())
                }
            }
            if let last = draft.rows.last {
                Text((last.warm ? "Calentamiento · " : "Última serie · ") +
                     (ticket.slots.first { $0.id == last.id }?.name ?? last.id) + " × \(last.reps)")
                Button("Deshacer última serie") {
                    var next = draft
                    next.rows.removeLast()
                    next.until = .distantPast
                    save(next,ticket)
                }
            }
        }
        if ticket.day == today() {
            ForEach(ticket.slots) { slot in
                let done = draft.rows.filter { !$0.warm && $0.id == slot.id }.count
                Section {
                    if done < slot.sets {
                        SetForm(slot: slot, done: done, trigger: ticket.weekTrigger) { entry in
                            guard today() == ticket.day, draft.rows.count < 100,
                                  entry.at >= (draft.rows.last?.at ?? "") else {
                                message = "Revisa la fecha, la hora o el límite de 100 registros."
                                return
                            }
                            var next = draft
                            next.rows.append(entry)
                            next.until = Date().addingTimeInterval(entry.warm ? 0 : Double(slot.rest))
                            save(next,ticket)
                        }
                    } else { Label(slot.name, systemImage: "checkmark.circle.fill").foregroundStyle(.mint) }
                }
            }
        } else { Text("El registro está disponible el día programado.") }
        if count > 0 && !demo {
            Section("Volver al PC") {
                if let url = exported {
                    ShareLink(item:url) { Label("Guardar o compartir .rbs",systemImage:"square.and.arrow.up") }
                    Text("En el PC abre Recibir sesión y revisa el registro antes de confirmar.")
                } else { Button("Preparar registro cifrado") { prepare(ticket) } }
            }
        }
    }

    func unlock() {
        guard let data = planData else { return }
        busy = true
        let pass = password
        Task { @MainActor in
            defer { busy = false }
            do {
                let result = try await Task.detached { () throws -> (Ticket,Draft) in
                    let ticket: Ticket = try Envelope.read(data,pass)
                    try ticket.validate()
                    let url = try draftURL(ticket.id)
                    let cached: Draft = FileManager.default.fileExists(atPath:url.path)
                        ? try Envelope.read(Data(contentsOf:url),pass) : Draft()
                    return (ticket,cached)
                }.value
                draft = result.1
                plan = result.0
            } catch { message = "No se pudo abrir el plan o su borrador. Revisa el archivo y la contraseña." }
        }
    }

    func save(_ next: Draft, _ ticket: Ticket) {
        if demo { draft = next; return }
        busy = true
        let pass = password
        Task { @MainActor in
            defer { busy = false }
            do {
                try await Task.detached {
                    try Envelope.seal(next,pass).write(to:draftURL(ticket.id), options:[.atomic,.completeFileProtection])
                }.value
                draft = next
                exported = nil
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            } catch { message = "No se guardó el cambio. Revisa el espacio y vuelve a intentarlo." }
        }
    }

    func prepare(_ ticket: Ticket) {
        busy = true
        let pass = password, rows = draft.rows
        Task { @MainActor in
            defer { busy = false }
            do {
                exported = try await Task.detached {
                    let file = ReturnFile(session:try Session(ticket,rows))
                    let url = FileManager.default.temporaryDirectory.appendingPathComponent("OptiGain-"+ticket.id+".rbs")
                    try Envelope.seal(file,pass).write(to:url,options:[.atomic,.completeFileProtection])
                    return url
                }.value
            } catch { message = "No se pudo crear el archivo. Tu borrador se conserva." }
        }
    }
}

private struct SetForm: View {
    let slot: Slot
    let done: Int
    let trigger: [String]?
    let record: (Entry) -> Void
    @State private var reps = 1
    @State private var weight = -1
    @State private var rir = -1
    @State private var limiter = ""
    @State private var initialized = false
    var body: some View {
        Text(slot.name).font(.title2.bold())
        Text("Serie \(done+1) de \(slot.sets) · \(slot.reps) rep · \(slot.rest) s").foregroundStyle(.secondary)
        if !slot.cue.isEmpty { DisclosureGroup("Cómo hacerlo") { Text(slot.cue) } }
        Picker("Carga",selection:$weight) {
            Text("Elegir").tag(-1)
            ForEach(slot.choices) { Text($0.label).tag($0.id) }
        }
        Stepper("\(reps) repeticiones",value:$reps,in:1...999)
        Picker("En reserva",selection:$rir) {
            Text("Sin valorar").tag(-1)
            ForEach(0...5,id:\.self) { Text($0 == 5 ? "5+" : String($0)).tag($0) }
        }
        Picker("¿Qué te limitó?",selection:$limiter) {
            Text("Sin indicar").tag("")
            Text("Agarre").tag("grip")
            Text("Torso").tag("core")
            Text("Músculo objetivo").tag("target")
            Text("Cansancio general").tag("general")
        }
        Button("Registrar serie efectiva") { add(false) }.buttonStyle(.borderedProminent).disabled(weight < 0)
        Button("Solo calentamiento") { add(true) }.buttonStyle(.borderless).disabled(weight < 0)
        .onAppear {
            if !initialized {
                initialized = true
                reps = slot.reps
                weight = slot.grams ?? (slot.choices.first?.id == 0 ? 0 : -1)
            }
        }
    }
    func add(_ warm: Bool) {
        guard slot.choices.contains(where: { $0.id == weight }) else { return }
        record(Entry(id:slot.id,at:Session.clock().string(from:Date()),grams:weight,reps:reps,
                     target:slot.sets,plannedReps:slot.reps,rir:rir < 0 ? nil : rir,
                     plannedGrams:slot.grams,trialBase:warm ? nil : slot.trialBase,
                     warm:warm,unloading:!warm && slot.unloading,
                     limiter:warm || limiter.isEmpty ? nil : limiter,weekTrigger:warm ? nil : trigger))
        rir = -1
        limiter = ""
    }
}

#Preview { TrainingView() }
