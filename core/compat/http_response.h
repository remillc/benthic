// SPDX-License-Identifier: GPL-2.0
// Benthic — reads one whole HTTP/1.1 response, for the HTTPS clients that work on a socket
// (https_mbedtls.cpp, https_openssl.cpp). A response the connection cut short is an error, never a short
// body: the list of dives or the archive of divelogs.de would reach the import as a damaged file.
#ifndef BENTHIC_HTTP_RESPONSE_H
#define BENTHIC_HTTP_RESPONSE_H

#include <cctype>
#include <cstdio>
#include <cstdlib>
#include <string>

// The chunks of `in`, joined in `out`. False when the last chunk (of size 0) is missing or a chunk is short.
inline bool benthic_decode_chunked(const std::string &in, std::string &out)
{
	out.clear();
	size_t pos = 0;
	for (;;) {
		size_t eol = in.find("\r\n", pos);
		if (eol == std::string::npos || !isxdigit(static_cast<unsigned char>(in[pos])))
			return false;
		size_t len = strtoul(in.substr(pos, eol - pos).c_str(), nullptr, 16);
		if (len == 0)
			return true;
		if (in.size() - (eol + 2) < len)
			return false;
		out.append(in, eol + 2, len);
		pos = eol + 2 + len + 2;
		if (pos >= in.size())
			return false;
	}
}

// Splits `response`, everything the connection gave. `closed` is true when the server ended the connection,
// false when the reading stopped on an error or the time limit. Returns 0 (`status` and `body` filled in),
// -6 when it is not an HTTP response, -4 when the connection broke before its end.
inline int benthic_read_http_response(const std::string &response, bool closed, int &status, std::string &body)
{
	size_t end = response.find("\r\n\r\n");
	int code = 0;
	if (end == std::string::npos || sscanf(response.c_str(), "HTTP/%*s %d", &code) != 1)
		return -6;
	std::string headers = response.substr(0, end);
	for (char &c: headers)
		c = static_cast<char>(tolower(static_cast<unsigned char>(c)));
	std::string content = response.substr(end + 4);
	const std::string length_name = "\r\ncontent-length:";
	size_t length_at = headers.find(length_name);
	if (headers.find("transfer-encoding: chunked") != std::string::npos) {
		std::string decoded;
		if (!benthic_decode_chunked(content, decoded))
			return -4;
		content.swap(decoded);
	} else if (length_at != std::string::npos) {
		size_t length = strtoul(headers.c_str() + length_at + length_name.size(), nullptr, 10);
		if (content.size() < length)
			return -4;
		content.resize(length);
	} else if (!closed) {
		// Neither a length nor chunks: only the end of the connection marks the end of the body.
		return -4;
	}
	status = code;
	body.swap(content);
	return 0;
}

#endif
