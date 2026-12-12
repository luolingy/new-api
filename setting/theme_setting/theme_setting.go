package theme_setting

import (
	"errors"
	"net/url"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/setting/config"
)

// maxBackgroundImageURLLength bounds the option value so a malformed paste
// cannot bloat the option table or the /api/status payload.
const maxBackgroundImageURLLength = 2048

// SiteTheme is the optional site-wide frontend theme. The background image is
// the activation switch: an empty URL leaves the default dashboard untouched,
// while a configured URL enables the glass card treatment on top of it.
type SiteTheme struct {
	BackgroundImage string `json:"background_image"`
	// BackgroundImagePortrait replaces BackgroundImage on narrow or upright
	// viewports (phones, tablets in portrait, narrow windows). An empty value
	// falls back to the landscape image.
	BackgroundImagePortrait string `json:"background_image_portrait"`
	// BackgroundPosition is a CSS background-position keyword pair (e.g.
	// "center", "center top", "left center"). It lets an image keep a chosen
	// region visible when the viewport crops it.
	BackgroundPosition string `json:"background_position"`
	GlassCards         bool   `json:"glass_cards"`
	// CardOpacity is the opacity (0-100) of the glass panels (cards, popovers,
	// the sidebar). Lower values let the background image show through more.
	CardOpacity int `json:"card_opacity"`
}

// DefaultCardOpacity matches the historical hard-coded card opacity.
const DefaultCardOpacity = 68

var defaultSiteTheme = SiteTheme{
	BackgroundImage:         "",
	BackgroundImagePortrait: "",
	BackgroundPosition:      DefaultBackgroundPosition,
	GlassCards:              true,
	CardOpacity:             DefaultCardOpacity,
}

// Background image variants. The landscape image is the default for wide
// viewports; the portrait image replaces it on narrow or upright screens.
const (
	BackgroundVariantLandscape = "landscape"
	BackgroundVariantPortrait  = "portrait"
)

// BackgroundImageOptionKey returns the option key that stores a variant's image.
// Anything that is not the portrait variant maps to the landscape image.
func BackgroundImageOptionKey(variant string) string {
	if variant == BackgroundVariantPortrait {
		return "theme.background_image_portrait"
	}
	return "theme.background_image"
}

// BackgroundImageURL returns the stored image URL of a variant, or "" when unset.
func (s SiteTheme) BackgroundImageURL(variant string) string {
	if variant == BackgroundVariantPortrait {
		return s.BackgroundImagePortrait
	}
	return s.BackgroundImage
}

// DefaultBackgroundPosition centers the image on both axes.
const DefaultBackgroundPosition = "center"

// allowedBackgroundPositions is the fixed set of values the admin UI can pick.
// Restricting to keywords keeps the value safe inside an inline style and avoids
// arbitrary CSS injection through the option row.
var allowedBackgroundPositions = map[string]struct{}{
	"center":        {},
	"left top":      {},
	"center top":    {},
	"right top":     {},
	"left center":   {},
	"right center":  {},
	"left bottom":   {},
	"center bottom": {},
	"right bottom":  {},
}

var siteTheme = defaultSiteTheme

func init() {
	config.GlobalConfig.Register("theme", &siteTheme)
}

// GetSiteTheme returns a snapshot of the active site theme settings.
func GetSiteTheme() SiteTheme {
	return siteTheme
}

// NormalizedBackgroundPosition returns the stored position, falling back to the
// default when it is empty or not one of the accepted keywords.
func (s SiteTheme) NormalizedBackgroundPosition() string {
	position := strings.ToLower(strings.TrimSpace(s.BackgroundPosition))
	if _, ok := allowedBackgroundPositions[position]; ok {
		return position
	}
	return DefaultBackgroundPosition
}

// ValidateBackgroundPosition accepts an empty value (meaning center) or one of
// the allowed keyword pairs.
func ValidateBackgroundPosition(value string) error {
	position := strings.ToLower(strings.TrimSpace(value))
	if position == "" {
		return nil
	}
	if _, ok := allowedBackgroundPositions[position]; ok {
		return nil
	}
	return errors.New("背景图片焦点位置无效")
}

// NormalizedCardOpacity returns the stored opacity clamped to 0-100, falling
// back to the default when it is unset (0 is a valid "fully transparent" value,
// but an absent option also reads as 0, so treat it as the default instead).
func (s SiteTheme) NormalizedCardOpacity() int {
	if s.CardOpacity <= 0 {
		return DefaultCardOpacity
	}
	if s.CardOpacity > 100 {
		return 100
	}
	return s.CardOpacity
}

// ValidateCardOpacity accepts an empty value or an integer between 0 and 100.
func ValidateCardOpacity(value string) error {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return nil
	}
	opacity, err := strconv.Atoi(trimmed)
	if err != nil {
		return errors.New("卡片不透明度必须是 0 到 100 的整数")
	}
	if opacity < 0 || opacity > 100 {
		return errors.New("卡片不透明度必须是 0 到 100 的整数")
	}
	return nil
}

// ValidateBackgroundImageURL accepts only absolute http(s) URLs or a
// root-relative path. The value ends up inside a CSS url() token, so quotes,
// parentheses, backslashes, angle brackets, and whitespace are rejected
// outright instead of being escaped downstream.
func ValidateBackgroundImageURL(value string) error {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return nil
	}
	if len(trimmed) > maxBackgroundImageURLLength {
		return errors.New("背景图片 URL 过长")
	}
	if strings.ContainsAny(trimmed, "\"'()\\ \t\r\n<>") {
		return errors.New("背景图片 URL 包含不支持的字符")
	}
	if strings.HasPrefix(trimmed, "//") {
		return errors.New("背景图片 URL 不能使用协议相对地址")
	}
	if strings.HasPrefix(trimmed, "/") {
		return nil
	}
	parsed, err := url.Parse(trimmed)
	if err != nil {
		return errors.New("背景图片 URL 格式不正确")
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return errors.New("背景图片 URL 必须使用 http 或 https")
	}
	if parsed.Host == "" {
		return errors.New("背景图片 URL 缺少主机名")
	}
	return nil
}
