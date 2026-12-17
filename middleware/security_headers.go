package middleware

import (
	"github.com/gin-gonic/gin"
)

// SecurityHeaders 为所有响应统一设置基础安全响应头。
// HSTS 仅在 TLS 请求上设置（纯 HTTP 实例由反代补充）。
func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("X-Frame-Options", "DENY")
		c.Header("Referrer-Policy", "strict-origin-when-cross-origin")
		// Turnstile loads its script and widget from challenges.cloudflare.com.
		// Keep that origin in the policy so enabling Turnstile cannot break
		// login, registration or password recovery.
		c.Header("Content-Security-Policy", "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss: https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'; base-uri 'self'")
		c.Header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()")
		if c.Request.TLS != nil {
			c.Header("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload")
		}
		c.Next()
	}
}
