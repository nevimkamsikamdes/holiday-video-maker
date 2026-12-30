// Cuts the main person or thing out of prepared pictures with Apple's Vision. Runs only on this Mac.
// Usage: xcrun swift tools/mac/foreground.swift in.jpg out.png [in2.jpg out2.png …]
import CoreImage
import Foundation
import Vision

let args = Array(CommandLine.arguments.dropFirst()), context = CIContext()
for i in stride(from: 0, to: args.count - 1, by: 2) {
  guard let photo = CIImage(contentsOf: URL(fileURLWithPath: args[i]), options: [.applyOrientationProperty: true]) else { continue }
  let handler = VNImageRequestHandler(ciImage: photo), request = VNGenerateForegroundInstanceMaskRequest()
  guard (try? handler.perform([request])) != nil, let found = request.results?.first, !found.allInstances.isEmpty,
    let buffer = try? found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler)
  else { continue }
  let clear = CIImage(color: .clear).cropped(to: photo.extent)
  let cut = photo.applyingFilter("CIBlendWithMask", parameters: [kCIInputBackgroundImageKey: clear, kCIInputMaskImageKey: CIImage(cvPixelBuffer: buffer)])
  try? context.writePNGRepresentation(of: cut, to: URL(fileURLWithPath: args[i + 1]), format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
}
