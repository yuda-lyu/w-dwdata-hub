import http from 'http'


/**
 * 以自訂處理函數啟動本機HTTP伺服器, 只聽127.0.0.1
 *
 * 供單一案例自訂回應(如缺必要結構之頁面、不結束之回應)時使用; 固定格式之各官方API路由見serverForTest
 *
 * @param {Function} handler 輸入處理函數(req,res,path)，path為含查詢參數之請求路徑，回傳字串者以200之HTML回應，回傳物件或null者以200之JSON回應，回傳undefined者由處理函數自行回應
 * @returns {Promise} 回傳Promise，resolve回傳{url,paths,close}物件，url為由路徑組出完整網址之函數，paths為依序收到之請求路徑陣列，close為關閉伺服器(含未結束之連線)之async函數
 * @example
 *
 * import serveWith from './tools/serveWith.mjs'
 *
 * let svr = await serveWith((req, res, path) => (path === '/a' ? { ok: true } : '<p>b</p>'))
 * console.log(svr.url('/a'))
 * // => 'http://127.0.0.1:54321/a'
 * await svr.close()
 *
 */
async function serveWith(handler) {
    let paths = []
    let server = http.createServer(async (req, res) => {
        paths.push(req.url)
        let r = await handler(req, res, req.url)
        if (r === undefined) {
            return
        }
        let isHtml = typeof r === 'string'
        res.writeHead(200, { 'Content-Type': `${isHtml ? 'text/html' : 'application/json'}; charset=utf-8` })
        res.end(isHtml ? r : JSON.stringify(r))
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    let port = server.address().port
    return {
        url: (path) => `http://127.0.0.1:${port}${path}`,
        paths,
        close: () => new Promise((resolve) => {
            server.close(resolve)
            server.closeAllConnections()
        }),
    }
}


export default serveWith
