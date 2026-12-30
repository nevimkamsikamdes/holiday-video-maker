// Cuts every person out of a photo (at most four in one photo or crop) with Apple's Vision. Runs only on this Mac.
// Usage: xcrun swift tools/mac/people.swift FOLDER "photo.heic|left,top,right,bottom" …     the crop is in percent and may be left out
// Writes FOLDER/photo-1.png, photo-2.png … from left to right and prints "photo-1.png<TAB>x<TAB>y<TAB>width<TAB>height" in pixels of the whole photo.
import CoreImage
import Foundation
import Vision

let args = Array(CommandLine.arguments.dropFirst())
let context = CIContext(), folder = URL(fileURLWithPath: args[0]), srgb = CGColorSpace(name: CGColorSpace.sRGB)!

for item in args.dropFirst() {
  let parts = item.components(separatedBy: "|"), url = URL(fileURLWithPath: parts[0]), name = url.deletingPathExtension().lastPathComponent
  guard var photo = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else { continue }
  let full = photo.extent
  var left = 0.0, top = 0.0
  if parts.count == 2 {
    let c = parts[1].split(separator: ",").compactMap { Double($0) }
    left = full.width * c[0] / 100
    top = full.height * c[1] / 100
    photo = photo.cropped(to: CGRect(x: full.minX + left, y: full.minY + full.height * (100 - c[3]) / 100, width: full.width * (c[2] - c[0]) / 100, height: full.height * (c[3] - c[1]) / 100))
    photo = photo.transformed(by: CGAffineTransform(translationX: -photo.extent.minX, y: -photo.extent.minY))
  }
  let handler = VNImageRequestHandler(ciImage: photo), request = VNGeneratePersonInstanceMaskRequest()
  guard (try? handler.perform([request])) != nil, let found = request.results?.first else { continue }
  var people: [(x: Double, picture: CIImage, box: CGRect)] = []
  for i in found.allInstances {
    guard let buffer = try? found.generateScaledMaskForImage(forInstances: IndexSet(integer: i), from: handler) else { continue }
    let mask = CIImage(cvPixelBuffer: buffer), k = 400 / max(photo.extent.width, photo.extent.height)
    let small = mask.transformed(by: CGAffineTransform(scaleX: k, y: k)), w = Int(small.extent.width), h = Int(small.extent.height)
    var pixels = [UInt8](repeating: 0, count: w * h)
    context.render(small, toBitmap: &pixels, rowBytes: w, bounds: CGRect(x: 0, y: 0, width: w, height: h), format: .R8, colorSpace: nil)
    var n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0
    for y in 0..<h { for x in 0..<w where pixels[y * w + x] > 127 { n += 1; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) } }
    if n * 1000 < w * h * 8 { continue }
    let clear = CIImage(color: .clear).cropped(to: photo.extent)
    let cut = photo.applyingFilter("CIBlendWithMask", parameters: [kCIInputBackgroundImageKey: clear, kCIInputMaskImageKey: mask])
    let box = CGRect(x: Double(max(0, x0 - 2)) / k, y: photo.extent.height - Double(min(h, y1 + 3)) / k, width: Double(min(w, x1 + 3) - max(0, x0 - 2)) / k, height: Double(min(h, y1 + 3) - max(0, y0 - 2)) / k).intersection(photo.extent).integral
    people.append((Double(x0 + x1) / 2, cut.cropped(to: box), box))
  }
  for (i, p) in people.sorted(by: { $0.x < $1.x }).enumerated() {
    let file = folder.appendingPathComponent("\(name)-\(i + 1).png")
    try? context.writePNGRepresentation(of: p.picture.transformed(by: CGAffineTransform(translationX: -p.box.minX, y: -p.box.minY)), to: file, format: .RGBA8, colorSpace: srgb)
    print("\(file.lastPathComponent)\t\(Int((left + p.box.minX).rounded()))\t\(Int((top + photo.extent.height - p.box.maxY).rounded()))\t\(Int(p.box.width))\t\(Int(p.box.height))")
  }
}
