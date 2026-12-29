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
