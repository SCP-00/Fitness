// macOS command-line interoperability check. Excluded from the iOS target.
import Foundation
let pass = "Prueba pública 🏋️"
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let bytes = try Data(contentsOf:folder.appendingPathComponent("sample.ogplan"))
let ticket: Ticket = try Envelope.read(bytes,pass)
try ticket.validate()
let slot = ticket.slots[0]
let rows = [true,false].map { warm in
    Entry(id:slot.id,at:Session.clock().string(from:Date()),grams:slot.choices[0].id,
          reps:slot.reps,target:slot.sets,plannedReps:slot.reps,rir:nil,plannedGrams:slot.grams,
          trialBase:nil,warm:warm,unloading:false,limiter:warm ? nil : "grip",weekTrigger:nil)
}
let file = ReturnFile(session:try Session(ticket,rows))
try Envelope.seal(file,pass).write(to:folder.appendingPathComponent("sample.rbs"))

func interval(_ start: Int, _ end: Int) -> DateInterval {
    DateInterval(start: Date(timeIntervalSince1970: Double(start * 60)), duration: Double((end-start)*60))
}
let night = interval(0, 480)
precondition(asleepMinutes([], awake: [], within: night) == nil)
precondition(asleepMinutes([night], awake: [night], within: night) == nil)
precondition(asleepMinutes([interval(-30, 300), interval(100, 600)], awake: [interval(60,90),interval(80,100)], within: night) == 440)
precondition(asleepMinutes([interval(0, 90), interval(180, 240)], awake: [], within: night) == 150)
print("Sleep interval regressions OK")
