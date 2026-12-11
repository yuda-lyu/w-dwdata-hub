import isestr from 'wsemi/src/isestr.mjs'


/**
 * 讀取欲過濾之股票代號陣列: 屬資料範圍之參數, 給了而無效即拋錯, 不得默默改抓全市場
 *
 * 未給(undefined、null)與空陣列代表全市場; 其餘須為各元素皆為非空字串之陣列
 *
 * @param {Array} [stockCodes] 輸入股票代號字串陣列
 * @returns {Array} 回傳股票代號陣列之副本, 空陣列代表全市場
 */
function getStockCodes(stockCodes) {

    //未給
    if (stockCodes === undefined || stockCodes === null) {
        return []
    }

    //check, 先複製再逐一檢核(稀疏陣列之空位複製後為undefined, 亦會被拒)
    let codes = Array.isArray(stockCodes) ? [...stockCodes] : null
    if (codes === null || !codes.every(isestr)) {
        throw new Error('invalid stockCodes: must be an array of non-empty strings')
    }

    return codes
}


export default getStockCodes
