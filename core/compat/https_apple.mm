// SPDX-License-Identifier: GPL-2.0
// Benthic — benthic_https_get() / benthic_https_post() on Apple platforms (iOS, macOS).
// TLS is the operating system's (NSURLSession, Apple's Secure Transport), so that the app
// links no encryption library of its own. Full validation: the system's trust store,
// chain and host name. The PEM file given to benthic_https_set_ca_file() is optional
// and only adds trusted authorities (development servers); the system's remain trusted.
#include "platform_https.h"

#import <Foundation/Foundation.h>
#import <Security/Security.h>

static std::string ca_file;

void benthic_https_set_ca_file(const std::string &path)
{
	ca_file = path;
}

// The certificates of a PEM file; an empty file, or none, gives an empty array.
static NSArray *extra_authorities()
{
	NSMutableArray *certificates = [NSMutableArray array];
	if (ca_file.empty())
		return certificates;
	NSString *text = [NSString stringWithContentsOfFile:[NSString stringWithUTF8String:ca_file.c_str()]
						   encoding:NSUTF8StringEncoding error:nil];
	if (!text)
		return certificates;
	NSString *begin = @"-----BEGIN CERTIFICATE-----", *end = @"-----END CERTIFICATE-----";
	NSUInteger at = 0;
	for (;;) {
		NSRange from = [text rangeOfString:begin options:0 range:NSMakeRange(at, text.length - at)];
		if (from.location == NSNotFound)
			break;
		NSUInteger bodyStart = from.location + from.length;
		NSRange to = [text rangeOfString:end options:0 range:NSMakeRange(bodyStart, text.length - bodyStart)];
		if (to.location == NSNotFound)
			break;
		NSString *base64 = [text substringWithRange:NSMakeRange(bodyStart, to.location - bodyStart)];
		NSData *der = [[NSData alloc] initWithBase64EncodedString:base64
								   options:NSDataBase64DecodingIgnoreUnknownCharacters];
		SecCertificateRef certificate = der ? SecCertificateCreateWithData(nullptr, (__bridge CFDataRef)der) : nullptr;
		if (certificate) {
			[certificates addObject:(__bridge id)certificate];
			CFRelease(certificate);
		}
		at = to.location + to.length;
	}
	return certificates;
}

@interface BenthicHttpsDelegate : NSObject <NSURLSessionTaskDelegate>
@property(nonatomic, strong) NSArray *authorities;
@end

@implementation BenthicHttpsDelegate
// No redirect: the response of the address asked for is the one returned.
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task
	willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request
	completionHandler:(void (^)(NSURLRequest *))completionHandler
{
	completionHandler(nil);
}

- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task
	didReceiveChallenge:(NSURLAuthenticationChallenge *)challenge
	completionHandler:(void (^)(NSURLSessionAuthChallengeDisposition, NSURLCredential *))completionHandler
{
	if (![challenge.protectionSpace.authenticationMethod isEqualToString:NSURLAuthenticationMethodServerTrust] ||
	    self.authorities.count == 0) {
		completionHandler(NSURLSessionAuthChallengePerformDefaultHandling, nil);
		return;
	}
	// The system's authorities plus the extra ones, then the usual evaluation (chain and host name).
	SecTrustRef trust = challenge.protectionSpace.serverTrust;
	SecTrustSetAnchorCertificates(trust, (__bridge CFArrayRef)self.authorities);
	SecTrustSetAnchorCertificatesOnly(trust, false);
	if (SecTrustEvaluateWithError(trust, nullptr))
		completionHandler(NSURLSessionAuthChallengeUseCredential, [NSURLCredential credentialForTrust:trust]);
	else
		completionHandler(NSURLSessionAuthChallengeCancelAuthenticationChallenge, nil);
}
@end

static int https_request(NSString *method, const std::string &url, const std::string &user_agent,
			 const std::string &accept, const std::string &content_type, const std::string &request_body,
			 int timeout_seconds, int &status, std::string &body)
{
	if (url.compare(0, 8, "https://") != 0)
		return -1;
	if (timeout_seconds <= 0)
		timeout_seconds = 5;
	__block int result = -4;
	@autoreleasepool {
		NSURL *address = [NSURL URLWithString:[NSString stringWithUTF8String:url.c_str()]];
		if (!address)
			return -1;
		NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:address];
		request.HTTPMethod = method;
		request.timeoutInterval = timeout_seconds;
		request.cachePolicy = NSURLRequestReloadIgnoringLocalCacheData;
		[request setValue:[NSString stringWithUTF8String:accept.c_str()] forHTTPHeaderField:@"Accept"];
		[request setValue:[NSString stringWithUTF8String:user_agent.c_str()] forHTTPHeaderField:@"User-Agent"];
		if ([method isEqualToString:@"POST"]) {
			[request setValue:[NSString stringWithUTF8String:content_type.c_str()] forHTTPHeaderField:@"Content-Type"];
			request.HTTPBody = [NSData dataWithBytes:request_body.data() length:request_body.size()];
		}

		NSURLSessionConfiguration *configuration = [NSURLSessionConfiguration ephemeralSessionConfiguration];
		configuration.timeoutIntervalForRequest = timeout_seconds;
		configuration.timeoutIntervalForResource = timeout_seconds * 4;
		configuration.TLSMinimumSupportedProtocolVersion = tls_protocol_version_TLSv12;
		BenthicHttpsDelegate *delegate = [BenthicHttpsDelegate new];
		delegate.authorities = extra_authorities();
		NSURLSession *session = [NSURLSession sessionWithConfiguration:configuration delegate:delegate delegateQueue:nil];

		__block std::string received;
		__block int code = 0;
		dispatch_semaphore_t done = dispatch_semaphore_create(0);
		NSURLSessionDataTask *task = [session dataTaskWithRequest:request
			completionHandler:^(NSData *data, NSURLResponse *response, NSError *error) {
				if (error) {
					switch (error.code) {
					case NSURLErrorSecureConnectionFailed:
					case NSURLErrorServerCertificateHasBadDate:
					case NSURLErrorServerCertificateUntrusted:
					case NSURLErrorServerCertificateHasUnknownRoot:
					case NSURLErrorServerCertificateNotYetValid:
					case NSURLErrorCancelled: // the trust evaluation refused the certificate
						result = -5;
						break;
					default:
						result = -4;
					}
				} else if (![response isKindOfClass:[NSHTTPURLResponse class]]) {
					result = -6;
				} else {
					code = static_cast<int>(((NSHTTPURLResponse *)response).statusCode);
					if (data.length)
						received.assign(static_cast<const char *>(data.bytes), data.length);
					result = 0;
				}
				dispatch_semaphore_signal(done);
			}];
		[task resume];
		dispatch_semaphore_wait(done, DISPATCH_TIME_FOREVER);
		[session finishTasksAndInvalidate];
		if (result == 0) {
			status = code;
			body = received;
		}
	}
	return result;
}

int benthic_https_get(const std::string &url, const std::string &user_agent,
			int timeout_seconds, int &status, std::string &body)
{
	return https_request(@"GET", url, user_agent, "text/plain", std::string(), std::string(), timeout_seconds, status, body);
}

int benthic_https_post(const std::string &url, const std::string &user_agent, const std::string &accept,
			 const std::string &content_type, const std::string &request_body,
			 int timeout_seconds, int &status, std::string &body)
{
	return https_request(@"POST", url, user_agent, accept, content_type, request_body, timeout_seconds, status, body);
}
