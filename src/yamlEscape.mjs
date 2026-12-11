/**
 * 轉義YAML frontmatter之雙引號字串值: 反斜線與雙引號加上跳脫, 換行改為空白
 *
 * @param {String} str 輸入待轉義字串
 * @returns {String} 回傳可置於雙引號內之字串
 */
function yamlEscape(str) {
    return String(str)
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\r\n|\r|\n/g, ' ')
}


export default yamlEscape
