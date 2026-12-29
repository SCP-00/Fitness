import Foundation

// Intervals from a single source. Overlap is counted once and awake wins.
func asleepMinutes(_ asleep: [DateInterval], awake: [DateInterval],
                   within window: DateInterval) -> Int? {
    var edges = [(Date, Int, Int)]()
    for (intervals, isSleep) in [(asleep, true), (awake, false)] {
        for range in intervals {
            guard let clipped = range.intersection(with: window), clipped.duration > 0 else { continue }
            edges.append((clipped.start, isSleep ? 1 : 0, isSleep ? 0 : 1))
            edges.append((clipped.end, isSleep ? -1 : 0, isSleep ? 0 : -1))
        }
    }
    var previous = window.start
    var sleeping = 0, waking = 0
    var seconds: TimeInterval = 0
    for (time, sleepChange, awakeChange) in edges.sorted(by: { $0.0 < $1.0 }) {
        if sleeping > 0 && waking == 0 { seconds += time.timeIntervalSince(previous) }
        sleeping += sleepChange
        waking += awakeChange
        previous = time
    }
    return seconds >= 60 ? Int(seconds / 60) : nil
}
