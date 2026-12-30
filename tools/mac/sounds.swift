// Finds speech, laughter, cheering and similar in recordings with Apple's SoundAnalysis. Runs only on this Mac.
// Usage: xcrun swift tools/mac/sounds.swift one.wav two.wav …     prints "one.wav<TAB>speech<TAB>1.2<TAB>3.4"
import Foundation
import SoundAnalysis

let wanted: [String: String] = [
  "speech": "speech", "laughter": "laughter", "baby_laughter": "laughter", "giggling": "laughter", "belly_laugh": "laughter", "chuckle_chortle": "laughter",
  "cheering": "cheering", "applause": "applause", "singing": "singing", "children_shouting": "kids", "shout": "shout",
]

final class Collector: NSObject, SNResultsObserving {
  var parts: [(String, Double, Double)] = []
  func request(_ request: SNRequest, didProduce result: SNResult) {
    guard let r = result as? SNClassificationResult else { return }
    let from = r.timeRange.start.seconds, to = from + r.timeRange.duration.seconds
    for c in r.classifications where c.confidence > 0.5 {
      guard let name = wanted[c.identifier] else { continue }
      if let i = parts.lastIndex(where: { $0.0 == name && $0.2 >= from - 0.6 }) { parts[i].2 = max(parts[i].2, to) } else { parts.append((name, from, to)) }
    }
  }
}

for file in CommandLine.arguments.dropFirst() {
  guard let analyzer = try? SNAudioFileAnalyzer(url: URL(fileURLWithPath: file)), let request = try? SNClassifySoundRequest(classifierIdentifier: .version1) else { continue }
  request.windowDuration = CMTime(seconds: 1.0, preferredTimescale: 48000)
  request.overlapFactor = 0.75
  let collector = Collector()
  guard (try? analyzer.add(request, withObserver: collector)) != nil else { continue }
  analyzer.analyze()
  for p in collector.parts { print("\((file as NSString).lastPathComponent)\t\(p.0)\t\(String(format: "%.1f", p.1))\t\(String(format: "%.1f", p.2))") }
}
