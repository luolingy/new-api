package service

import (
	"path/filepath"
	"strings"
)

// isConfinableRelativePath reports whether dir is a safe on-disk location for
// application-owned files: it must be relative to the working directory and
// must not climb out of it. Absolute paths (POSIX "/..." and Windows "C:\...")
// are rejected so an operator-supplied or attacker-controlled directory
// cannot move the store, delete, or read paths out of the deployment tree.
func isConfinableRelativePath(dir string) bool {
	trimmed := strings.TrimSpace(dir)
	if trimmed == "" {
		return false
	}
	if trimmed[0] == '/' || trimmed[0] == '\\' {
		return false
	}
	// A Windows drive prefix, e.g. "C:" or "c:".
	if len(trimmed) >= 2 && trimmed[1] == ':' && ((trimmed[0] >= 'a' && trimmed[0] <= 'z') || (trimmed[0] >= 'A' && trimmed[0] <= 'Z')) {
		return false
	}
	for segment := range strings.SplitSeq(filepath.ToSlash(trimmed), "/") {
		if segment == ".." {
			return false
		}
	}
	return true
}
