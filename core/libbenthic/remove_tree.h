// SPDX-License-Identifier: GPL-2.0
// Removing a folder that holds a git repository.
#ifndef BENTHIC_REMOVE_TREE_H
#define BENTHIC_REMOVE_TREE_H

#include <filesystem>
#include <system_error>

namespace benthic::internal {

// std::filesystem::remove_all(), also for read-only files. git marks the files of .git/objects read-only, and Windows
// refuses to delete those: the removal stopped halfway. On a failure there, the read-only marks of what is left are
// cleared and the removal is tried once more. Symbolic links are removed, never followed.
inline void remove_tree(const std::filesystem::path &dir, std::error_code &ec)
{
	namespace fs = std::filesystem;
	fs::remove_all(dir, ec);
#ifdef _WIN32
	if (!ec)
		return;
	std::error_code walk, ignored;
	for (fs::recursive_directory_iterator it(dir, walk), end; !walk && it != end; it.increment(walk)) {
		if (!it->is_symlink(ignored))
			fs::permissions(it->path(), fs::perms::owner_write, fs::perm_options::add, ignored);
	}
	fs::remove_all(dir, ec);
#endif
}

} // namespace benthic::internal

#endif
