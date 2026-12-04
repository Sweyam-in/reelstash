package server

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

// localWebHandler serves the two built Vite apps beside the API for local packages.
func localWebHandler(api http.Handler, dir string) http.Handler {
	files := http.FileServer(http.Dir(dir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path
		if strings.HasPrefix(path, "/api/") || strings.HasPrefix(path, "/auth/") || path == "/healthz" {
			api.ServeHTTP(w, r)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			api.ServeHTTP(w, r)
			return
		}
		entry := "index.html"
		switch {
		case isConsolePath(path):
			entry = "admin.html"
		case path != "/":
			if info, err := os.Stat(filepath.Join(dir, filepath.Clean(strings.TrimPrefix(path, "/")))); err == nil && !info.IsDir() {
				files.ServeHTTP(w, r)
				return
			}
		}
		http.ServeFile(w, r, filepath.Join(dir, entry))
	})
}

// The console (Admin, Files and Downloads) is one app that routes these paths itself.
func isConsolePath(path string) bool {
	for _, root := range []string{"/admin", "/files", "/downloads"} {
		if path == root || strings.HasPrefix(path, root+"/") {
			return true
		}
	}
	return false
}
