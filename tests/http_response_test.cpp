// SPDX-License-Identifier: GPL-2.0
// Benthic — the HTTP response of the socket HTTPS clients (core/compat/http_response.h): a response cut short by
// the connection is an error, not a short body (a divelogs.de archive cut short reached the import as a damaged file).
// Built by poc/build.sh (build/poc/http-response); alone: g++ -std=c++20 -I. tests/http_response_test.cpp -o http-response
#include "core/compat/http_response.h"

#include <cstdio>

static int failures = 0;

static void check(bool ok, const char *what)
{
	printf("%s: %s\n", ok ? "ok" : "FAIL", what);
	if (!ok)
		failures++;
}

int main()
{
	const std::string ok = "HTTP/1.1 200 OK\r\nContent-Type: application/zip\r\n";
	int status = 0;
	std::string body;

	const std::string with_length = ok + "Content-Length: 6\r\n\r\nPK1234";
	check(benthic_read_http_response(with_length, true, status, body) == 0 && status == 200 && body == "PK1234", "a whole body with its length");
	check(benthic_read_http_response(with_length, false, status, body) == 0 && body == "PK1234", "whole by its length, whatever ends the connection");
	body = "before";
	check(benthic_read_http_response(with_length.substr(0, with_length.size() - 2), true, status, body) == -4 && body == "before", "fewer bytes than the length: cut short");
	check(benthic_read_http_response(ok + "Content-Length: 0\r\n\r\n", true, status, body) == 0 && body.empty(), "an empty body");

	const std::string chunked = ok + "Transfer-Encoding: chunked\r\n\r\n4\r\nPK12\r\nA;x=1\r\n0123456789\r\n0\r\n\r\n";
	check(benthic_read_http_response(chunked, true, status, body) == 0 && body == "PK120123456789", "the chunks are joined");
	const size_t head = chunked.find("\r\n\r\n") + 4;
	const size_t last = chunked.rfind("0\r\n\r\n") + 3; // the size line of the last chunk is the end
	bool all_refused = true;
	for (size_t n = head; n < last; n++)
		all_refused = all_refused && benthic_read_http_response(chunked.substr(0, n), true, status, body) == -4;
	check(all_refused, "chunks cut at any byte: cut short");

	const std::string bare = ok + "\r\n<xml/>";
	check(benthic_read_http_response(bare, true, status, body) == 0 && body == "<xml/>", "no length: ended by the server");
	check(benthic_read_http_response(bare, false, status, body) == -4, "no length and the connection broke: cut short");

	check(benthic_read_http_response("HTTP/1.1 200 OK\r\nContent-", false, status, body) == -6, "cut in the headers");
	check(benthic_read_http_response("", false, status, body) == -6, "nothing received");
	check(benthic_read_http_response("HTTP/1.1 404 Not Found\r\ncontent-length: 2\r\n\r\nno", true, status, body) == 0 && status == 404 && body == "no", "an error page keeps its status");
	return failures ? 1 : 0;
}
