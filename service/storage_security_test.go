package service

import (
	"testing"

	"github.com/stretchr/testify/require"
)

// TestConfinableRelativePath locks in the rule that operator-supplied
// application-owned directories (UPLOADS_DIR, IMAGE_PLAYGROUND_DIR,
// storage.local_dir) must stay inside the working tree.
func TestConfinableRelativePath(t *testing.T) {
	require.True(t, isConfinableRelativePath("data/uploads"))
	require.True(t, isConfinableRelativePath("./uploads"))

	abs := []string{
		"/etc",
		"/var/www/uploads",
		"C:\\Windows\\System32",
		"C:/Windows",
		"c:\\Program Files",
		"\\server",
		"",
		"   ",
	}
	for _, dir := range abs {
		require.False(t, isConfinableRelativePath(dir), "path %q must not be confining", dir)
	}

	escaping := []string{"../outside", "data/../../outside", "a/.."}
	for _, dir := range escaping {
		require.False(t, isConfinableRelativePath(dir), "escaping path %q must be rejected", dir)
	}
}
