#import <Foundation/Foundation.h>
#import <CoreGraphics/CoreGraphics.h>
/// Plays finger paths at exact times. XCTest's own tap() waits for the screen to stop
/// moving, so it can never tap fast (Andy, 2026-12-19: "when you're pressing it fast").
/// Each path: [x, y, seconds, x, y, seconds, ...]. Down at the first, up at the last.
NSString *_Nullable playFingers(NSArray<NSArray<NSNumber *> *> *_Nonnull paths);
