// SPDX-License-Identifier: GPL-2.0
// What Benthic's copies of the database importers (import-shearwater_compat.cpp, import-cobalt_compat.cpp,
// import-divinglog_compat.cpp) share to name a dive site after its most specific field and put the broader place
// fields in its taxonomy. It does for them what core/compat/xslt/benthic-geo.xsl does for the import stylesheets, and
// follows its rules; the country list is the same one (benthic_countries.h, generated from that stylesheet).
#pragma once

#include "core/divelog.h"
#include "core/divesite.h"
#include "core/taxonomy.h"

#include "core/compat/benthic_countries.h"

#include <string>
#include <unordered_map>

namespace benthic_geo {

// XSLT's normalize-space(): trimmed, runs of white space made one space.
inline std::string normalize_space(const std::string &s)
{
	std::string out;
	bool pending = false;
	for (char c : s) {
		if (c == ' ' || c == '\t' || c == '\n' || c == '\r') {
			pending = !out.empty();
			continue;
		}
		if (pending)
			out += ' ';
		pending = false;
		out += c;
	}
	return out;
}

// What the stylesheet's translate() does to a name before the search: the letters A-Z and À-Ý (but Ð, × and Þ)
// made lower case, apostrophes (' and U+2019) removed. The text is UTF-8.
inline std::string lower(const std::string &s)
{
	std::string out;
	for (size_t i = 0; i < s.size(); i++) {
		unsigned char c = s[i];
		if (c >= 'A' && c <= 'Z') {
			out += (char)(c + 32);
		} else if (c == '\'') {
			continue;
		} else if (c == 0xE2 && i + 2 < s.size() && (unsigned char)s[i + 1] == 0x80 && (unsigned char)s[i + 2] == 0x99) {
			i += 2;
		} else if (c == 0xC3 && i + 1 < s.size()) {
			unsigned char d = s[i + 1];
			// U+00C0 to U+00DD, except U+00D0, U+00D7: +0x20
			if (d >= 0x80 && d <= 0x9D && d != 0x90 && d != 0x97) {
				out += (char)0xC3;
				out += (char)(d + 0x20);
			} else {
				out += (char)c;
				out += (char)d;
			}
			i++;
		} else {
			out += (char)c;
		}
	}
	return out;
}

// The canonical English name of a country given by one of its names (any case), else "".
inline std::string country_name(const std::string &text)
{
	static const std::unordered_map<std::string, std::string> names = [] {
		std::unordered_map<std::string, std::string> m;
		for (const country_alias &a : country_aliases)
			m.emplace(a.alias, a.name); // the first of two equal names wins, as the stylesheet's search
		return m;
	}();
	std::string lc = lower(normalize_space(text));
	if (lc.empty() || lc.find('|') != std::string::npos || lc.find('=') != std::string::npos)
		return std::string();
	auto it = names.find(lc);
	return it == names.end() ? std::string() : it->second;
}

// The taxonomy of a site, as xslt/benthic-geo.xsl's bc-geo gives it (origin: the diver's own word, GEOMANUAL):
// country (category 2), region (category 3, the first administrative level), city (category 5, the local name);
// place is one free-text field that can hold a country or a region: category 2 when it is a known country and no
// country was given, else category 3 when no region was given, else category 5 when no city was given.
inline taxonomy_data make_taxonomy(const std::string &country, const std::string &region, const std::string &city,
				   const std::string &place)
{
	taxonomy_data t;
	std::string c = normalize_space(country), r = normalize_space(region), ci = normalize_space(city),
		    p = normalize_space(place);
	if (!c.empty()) {
		std::string canon = country_name(c);
		taxonomy_set_category(t, TC_COUNTRY, canon.empty() ? c : canon, GEOMANUAL);
	}
	if (!r.empty())
		taxonomy_set_category(t, TC_ADMIN_L1, r, GEOMANUAL);
	if (!ci.empty())
		taxonomy_set_category(t, TC_LOCALNAME, ci, GEOMANUAL);
	if (!p.empty()) {
		std::string known = country_name(p);
		if (c.empty() && !known.empty())
			taxonomy_set_category(t, TC_COUNTRY, known, GEOMANUAL);
		else if (r.empty())
			taxonomy_set_category(t, TC_ADMIN_L1, p, GEOMANUAL);
		else if (ci.empty())
			taxonomy_set_category(t, TC_LOCALNAME, p, GEOMANUAL);
	}
	return t;
}

inline bool same_taxonomy(const taxonomy_data &a, const taxonomy_data &b)
{
	for (int cat = TC_OCEAN; cat < TC_NR_CATEGORIES; cat++)
		if (taxonomy_get_value(a, (taxonomy_category)cat) != taxonomy_get_value(b, (taxonomy_category)cat))
			return false;
	return true;
}

// The dive site of that name and taxonomy, made when the log has none. Two places that have the same name
// (a site called "Blue Hole" in two countries) are two sites.
inline dive_site *find_or_create_site(struct divelog *log, const std::string &name, const taxonomy_data &taxonomy)
{
	for (const auto &ds : log->sites)
		if (ds->name == name && same_taxonomy(ds->taxonomy, taxonomy))
			return ds.get();
	dive_site *ds = log->sites.create(name);
	ds->taxonomy = taxonomy;
	return ds;
}

// The site's name: the specific field, else the broader one.
inline std::string site_name(const std::string &specific, const std::string &broader)
{
	std::string s = normalize_space(specific);
	return s.empty() ? normalize_space(broader) : s;
}

// The free-text place that goes to the taxonomy: not when it is the site's name itself.
inline std::string place_for(const std::string &name, const std::string &place)
{
	std::string p = normalize_space(place);
	return p == name ? std::string() : p;
}

} // namespace benthic_geo
