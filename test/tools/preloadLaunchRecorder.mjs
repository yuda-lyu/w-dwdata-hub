//子行程前置(以node之--import載入): 以w-playwright之測試接縫取代BrowserType, 只記錄啟動次數並拒絕啟動, 不啟動任何瀏覽器
//記錄檔路徑由環境變數W_TEST_LAUNCH_LOG給定
import fs from 'fs'
import wpw from 'w-playwright'


wpw.setBrowserTypeForTest({
    launch: async () => {
        if (process.env.W_TEST_LAUNCH_LOG) {
            fs.appendFileSync(process.env.W_TEST_LAUNCH_LOG, 'launch\n')
        }
        throw new Error('launch intercepted by test')
    },
})
