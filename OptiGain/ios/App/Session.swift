import Foundation
import CryptoKit
import CommonCrypto
import Security

enum TransferError: Error { case invalid }

// Match desktop/portable.ts byte for byte, including the authenticated header.
enum Envelope {
    static func key(_ password: String, _ header: Data) throws -> SymmetricKey {
        guard (12...512).contains(password.utf16.count) else { throw TransferError.invalid }
        let salt = Array(header[4..<20])
        var bytes = [UInt8](repeating: 0, count: 32)
        let status = password.withCString { ptr in
            CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), ptr, password.utf8.count,
                                  salt, salt.count, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
                                  600000, &bytes, 32)
        }
        guard status == kCCSuccess else { throw TransferError.invalid }
        return SymmetricKey(data: bytes)
    }

    static func seal<T: Encodable>(_ value: T, _ password: String) throws -> Data {
        var random = [UInt8](repeating: 0, count: 28)
        guard SecRandomCopyBytes(kSecRandomDefault, 28, &random) == errSecSuccess else { throw TransferError.invalid }
        let header = Data("FBB1".utf8) + Data(random)
        let box = try AES.GCM.seal(JSONEncoder().encode(value), using: key(password, header),
                                   nonce: AES.GCM.Nonce(data: header.suffix(12)), authenticating: header)
        return header + box.ciphertext + box.tag
    }

    static func read<T: Decodable>(_ data: Data, _ password: String) throws -> T {
        guard (49...1_000_000).contains(data.count), data.prefix(4) == Data("FBB1".utf8) else { throw TransferError.invalid }
        let header = Data(data.prefix(32))
        let box = try AES.GCM.SealedBox(combined: Data(data.dropFirst(20)))
        let plain = try AES.GCM.open(box, using: key(password, header), authenticating: header)
        return try JSONDecoder().decode(T.self, from: plain)
    }
}

struct Load: Decodable, Identifiable {
    let id: Int
    let label: String
    init(from decoder: Decoder) throws {
        var pair = try decoder.unkeyedContainer()
        id = try pair.decode(Int.self)
        label = try pair.decode(String.self)
    }
}
struct Slot: Decodable, Identifiable {
    let id, name, cue: String
    let sets, reps, rest: Int
    let choices: [Load]
    let grams, trialBase: Int?
    let unloading: Bool
}
struct Ticket: Decodable {
    let id, location, day: String
    let slots: [Slot]
    let weekTrigger: [String]?
    func validate() throws {
        guard UUID(uuidString: id) != nil, id == id.lowercased(),
              ["gym","park","home"].contains(location), (1...30).contains(slots.count),
              Set(slots.map { $0.id }).count == slots.count,
              slots.allSatisfy({ s in
                  (1...5).contains(s.sets) && (1...999).contains(s.reps) &&
                  (0...7200).contains(s.rest) && !s.choices.isEmpty &&
                  s.choices.allSatisfy { (0...1000000).contains($0.id) } &&
                  Set(s.choices.map { $0.id }).count == s.choices.count
              }) else { throw TransferError.invalid }
    }
}
struct Entry: Codable {
    let id, at: String
    let grams, reps, target, plannedReps: Int
    let rir, plannedGrams, trialBase: Int?
    let warm, unloading: Bool
    let limiter: String?
    let weekTrigger: [String]?

    enum CodingKeys: String, CodingKey {
        case id, at, grams, reps, target, plannedReps, rir, plannedGrams, trialBase, warm, unloading, limiter, weekTrigger
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id)
        try c.encode(at, forKey: .at)
        try c.encode(grams, forKey: .grams)
        try c.encode(reps, forKey: .reps)
        try c.encode(target, forKey: .target)
        try c.encode(plannedReps, forKey: .plannedReps)
        // Desktop explicitly requires null for unknown RIR and load.
        try c.encode(rir, forKey: .rir)
        try c.encode(plannedGrams, forKey: .plannedGrams)
        try c.encodeIfPresent(trialBase, forKey: .trialBase)
        try c.encode(warm, forKey: .warm)
        try c.encode(unloading, forKey: .unloading)
        try c.encodeIfPresent(limiter, forKey: .limiter)
        try c.encodeIfPresent(weekTrigger, forKey: .weekTrigger)
    }
}
struct Session: Codable {
    let id, location, at: String
    let sets: [Entry]
    let seconds: Int
    static func clock() -> ISO8601DateFormatter {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime,.withFractionalSeconds]
        return f
    }
    init(_ ticket: Ticket, _ rows: [Entry]) throws {
        let f = Self.clock()
        guard let first = rows.first, let last = rows.last,
              let start = f.date(from:first.at), let end = f.date(from:last.at),
              rows.contains(where: { !$0.warm }) else { throw TransferError.invalid }
        id = ticket.id
        location = ticket.location
        at = first.at
        sets = rows
        seconds = Int(end.timeIntervalSince(start).rounded())
    }
}
struct ReturnFile: Encodable {
    let kind = "RB-session-1"
    let session: Session
}
