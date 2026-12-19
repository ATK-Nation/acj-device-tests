#import "Fingers.h"
#import <objc/message.h>

NSString *playFingers(NSArray<NSArray<NSNumber *> *> *paths) {
  Class Path = NSClassFromString(@"XCPointerEventPath"), Record = NSClassFromString(@"XCSynthesizedEventRecord");
  if (!Path || !Record) return @"no finger classes in this Xcode";
  id record = ((id(*)(id, SEL, id, long long))objc_msgSend)([Record alloc], NSSelectorFromString(@"initWithName:interfaceOrientation:"), @"fingers", 1);
  for (NSArray<NSNumber *> *p in paths) {
    CGPoint from = CGPointMake(p[0].doubleValue, p[1].doubleValue);
    id path = ((id(*)(id, SEL, CGPoint, double))objc_msgSend)([Path alloc], NSSelectorFromString(@"initForTouchAtPoint:offset:"), from, p[2].doubleValue);
    for (NSUInteger i = 3; i + 2 < p.count; i += 3)
      ((void (*)(id, SEL, CGPoint, double))objc_msgSend)(path, NSSelectorFromString(@"moveToPoint:atOffset:"), CGPointMake(p[i].doubleValue, p[i + 1].doubleValue), p[i + 2].doubleValue);
    ((void (*)(id, SEL, double))objc_msgSend)(path, NSSelectorFromString(@"liftUpAtOffset:"), p.lastObject.doubleValue);
    ((void (*)(id, SEL, id))objc_msgSend)(record, NSSelectorFromString(@"addPointerEventPath:"), path);
  }
  SEL play = NSSelectorFromString(@"synthesizeWithError:");
  if (![record respondsToSelector:play]) return @"this Xcode cannot play fingers";
  NSError *error = nil;
  BOOL ok = ((BOOL(*)(id, SEL, NSError **))objc_msgSend)(record, play, &error);
  return ok ? nil : (error.localizedDescription ?: @"the fingers did not play");
}
