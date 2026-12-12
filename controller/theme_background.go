package controller

import (
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/theme_setting"

	"github.com/gin-gonic/gin"
)

// resolveThemeBackgroundVariant maps the request `variant` parameter to the
// image variant it addresses. An absent value keeps the original behaviour and
// targets the landscape image.
func resolveThemeBackgroundVariant(raw string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", theme_setting.BackgroundVariantLandscape:
		return theme_setting.BackgroundVariantLandscape, nil
	case theme_setting.BackgroundVariantPortrait:
		return theme_setting.BackgroundVariantPortrait, nil
	}
	return "", errors.New("背景图片类型无效")
}

// UploadThemeBackground stores an administrator-uploaded site theme background
// image and points the theme at it. `variant` selects the landscape (default,
// wide screens) or portrait (narrow or upright screens) image. The file is
// written through the configured upload backend (local disk by default).
func UploadThemeBackground(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, service.MaxThemeBackgroundUploadBytes+64<<10)
	variant, err := resolveThemeBackgroundVariant(c.PostForm("variant"))
	if err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	fileHeader, err := c.FormFile("file")
	if err != nil {
		if strings.Contains(err.Error(), "too large") {
			common.ApiErrorMsg(c, "背景图片不能超过 4 MB")
			return
		}
		common.ApiErrorMsg(c, "请选择要上传的背景图片")
		return
	}
	if fileHeader.Size <= 0 {
		common.ApiErrorMsg(c, "背景图片文件为空")
		return
	}
	if fileHeader.Size > service.MaxThemeBackgroundUploadBytes {
		common.ApiErrorMsg(c, "背景图片不能超过 4 MB")
		return
	}
	file, err := fileHeader.Open()
	if err != nil {
		common.ApiErrorMsg(c, "无法读取背景图片")
		return
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, service.MaxThemeBackgroundUploadBytes+1))
	if err != nil {
		common.ApiErrorMsg(c, "无法读取背景图片")
		return
	}
	if len(data) > service.MaxThemeBackgroundUploadBytes {
		common.ApiErrorMsg(c, "背景图片不能超过 4 MB")
		return
	}
	contentType, ext, err := service.ValidateUploadedImage(data, service.MaxThemeBackgroundDimension)
	if err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}

	optionKey := theme_setting.BackgroundImageOptionKey(variant)
	previous := theme_setting.GetSiteTheme().BackgroundImageURL(variant)
	objectKey := service.NewThemeObjectKey(ext)
	imageURL, err := service.StoreUploadedImage(c.Request.Context(), "theme", objectKey, ext, contentType, data)
	if err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	if err := model.UpdateOption(optionKey, imageURL); err != nil {
		service.DeleteUploadedImageByURL(c.Request.Context(), imageURL)
		common.ApiError(c, err)
		return
	}
	if previous != "" && previous != imageURL {
		service.DeleteUploadedImageByURL(c.Request.Context(), previous)
	}
	recordManageAudit(c, "option.update", map[string]any{"key": optionKey})
	common.ApiSuccess(c, gin.H{"variant": variant, "url": imageURL})
}

// DeleteThemeBackground clears the configured site theme background image for
// one `variant` and removes the file when it was stored on this site.
func DeleteThemeBackground(c *gin.Context) {
	variant, err := resolveThemeBackgroundVariant(c.Query("variant"))
	if err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	optionKey := theme_setting.BackgroundImageOptionKey(variant)
	previous := theme_setting.GetSiteTheme().BackgroundImageURL(variant)
	if err := model.UpdateOption(optionKey, ""); err != nil {
		common.ApiError(c, err)
		return
	}
	if previous != "" {
		service.DeleteUploadedImageByURL(c.Request.Context(), previous)
	}
	recordManageAudit(c, "option.update", map[string]any{"key": optionKey})
	common.ApiSuccess(c, nil)
}
