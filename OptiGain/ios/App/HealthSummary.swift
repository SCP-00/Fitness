import SwiftUI
import HealthKit

private struct Summary {
    var steps: Int?
    var sleep: Int?
    var source: String?
}

private func readHealth() async throws -> Summary {
    let store = HKHealthStore()
    let steps = HKQuantityType(.stepCount)
    let sleep = HKCategoryType(.sleepAnalysis)
    try await store.requestAuthorization(toShare: [], read: [steps, sleep])
    let calendar = Calendar.current
    let now = Date()
    let day = calendar.startOfDay(for: now)
    guard let noon = calendar.date(bySettingHour: 12, minute: 0, second: 0, of: day),
          let start = calendar.date(byAdding: .day, value: -1, to: noon) else { return Summary() }
    let window = DateInterval(start: start, end: min(noon, now))
    let today = HKQuery.predicateForSamples(withStart: day, end: now, options: .strictStartDate)
    let total: Int? = await withCheckedContinuation { continuation in
        store.execute(HKStatisticsQuery(quantityType: steps, quantitySamplePredicate: today, options: .cumulativeSum) { _, stats, _ in
            let value = stats?.sumQuantity()?.doubleValue(for: .count())
            continuation.resume(returning: value.map { Int($0.rounded()) })
        })
    }
    let during = HKQuery.predicateForSamples(withStart: start, end: window.end)
    let samples: [HKCategorySample] = await withCheckedContinuation { continuation in
        store.execute(HKSampleQuery(sampleType: sleep, predicate: during, limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, rows, _ in
            continuation.resume(returning: rows as? [HKCategorySample] ?? [])
        })
    }
    // Keep the source with the most sleep stages. Never sum across apps.
    let grouped = Dictionary(grouping: samples) { $0.sourceRevision.source.bundleIdentifier }
    let values: Set<Int> = [HKCategoryValueSleepAnalysis.asleepCore.rawValue,
        HKCategoryValueSleepAnalysis.asleepREM.rawValue, HKCategoryValueSleepAnalysis.asleepDeep.rawValue,
        HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue]
    var best = Summary(steps: total)
    var most = 0
    for id in grouped.keys.sorted() {
        let rows = grouped[id] ?? []
        let stages = rows.filter { values.contains($0.value) }
        guard stages.count > most else { continue }
        let waking = rows.filter { $0.value == HKCategoryValueSleepAnalysis.awake.rawValue }
        func range(_ row: HKCategorySample) -> DateInterval { DateInterval(start: row.startDate, end: row.endDate) }
        if let minutes = asleepMinutes(stages.map(range), awake: waking.map(range), within: window) {
            best.sleep = minutes
            best.source = stages.first?.sourceRevision.source.name
            most = stages.count
        }
    }
    return best
}

struct HealthSummary: View {
    @State private var result: Summary?
    @State private var busy = false
    @State private var failed = false

    var body: some View {
        List {
            Section {
                Text("Consulta tus pasos de hoy y el sueño registrado en Salud, incluido el de tu Apple Watch si lo sincronizas.")
                Text("Solo lectura. Los datos se muestran aquí, no se guardan en el plan ni cambian tus cargas.").font(.footnote)
                if HKHealthStore.isHealthDataAvailable() {
                    Button(result == nil ? "Consultar Salud" : "Actualizar") {
                        busy = true
                        failed = false
                        Task {
                            defer { busy = false }
                            result = try? await readHealth()
                            failed = result == nil
                        }
                    }.disabled(busy)
                } else {
                    Text("Salud no está disponible en este dispositivo.")
                }
                if busy { ProgressView() }
                if failed { Text("No se pudo consultar Salud. Puedes seguir entrenando.") }
            }
            if let result {
                Section("Actividad") {
                    LabeledContent("Pasos de hoy", value: result.steps?.formatted() ?? "Sin datos")
                    LabeledContent("Sueño", value: result.sleep.map { "\($0/60) h \($0%60) min" } ?? "Sin datos")
                    if let source = result.source {
                        Text("Sueño de \(source). Desde ayer al mediodía hasta hoy al mediodía o la hora actual. Se elige la fuente con más registros de sueño.").font(.footnote)
                    }
                    if result.sleep == nil || result.steps == nil {
                        Text("Si faltan registros, revisa los permisos en Salud y la sincronización del reloj.").font(.footnote)
                    }
                }
            }
        }.navigationTitle("Salud y descanso")
    }
}
