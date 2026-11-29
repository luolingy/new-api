package storage_setting

import (
	"testing"

	"github.com/stretchr/testify/require"
)

// TestValidateLocalDirConfinesToRelativePath locks in that the local upload
// store cannot be pointed at an absolute host directory. An administrator
// setting storage.local_dir to an absolute path would let avatar/theme uploads
// write, delete, and serve files anywhere on the host.
func TestValidateLocalDirConfinesToRelativePath(t *testing.T) {
	// Relative, non-escaping paths are the supported form.
	require.NoError(t, ValidateLocalDir(""))
	require.NoError(t, ValidateLocalDir("data/uploads"))
	require.NoError(t, ValidateLocalDir("./uploads"))

	// Absolute POSIX and Windows paths must be refused.
	abs := []string{
		"/etc",
		"/var/www/uploads",
		"C:\\Windows\\System32",
		"C:/Windows",
		"c:\\Program Files",
		"\\server",
	}
	for _, dir := range abs {
		require.Errorf(t, ValidateLocalDir(dir), "absolute local dir %q must be rejected", dir)
	}

	// ".." escaping is still refused even without an absolute prefix.
	require.Error(t, ValidateLocalDir("../outside"))
	require.Error(t, ValidateLocalDir("data/../../outside"))
}
