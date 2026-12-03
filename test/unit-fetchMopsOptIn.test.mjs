import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import { createRequire } from 'module'
import { fileURLToPath, pathToFileURL } from 'url'


//對應: test/fetchMops.test.mjs之安裝版Chrome案例預設略過, 僅W_TEST_INSTALLED_CHROME=1時執行
//以子行程執行該檔, 前置模組取代BrowserType只記錄啟動次數; CHROME_PATH指向node執行檔, 即使攔截失效也不會啟動任何瀏覽器


let fdTest = path.dirname(fileURLToPath(import.meta.url))
let fdTmp = path.join(fdTest, '_tmp', 'unit-fetchMopsOptIn')
let urlPreload = pathToFileURL(path.join(fdTest, 'tools', 'preloadLaunchRecorder.mjs')).href
let fpMocha = createRequire(import.meta.url).resolve('mocha/bin/mocha.js')
let fpSpec = path.join(fdTest, 'fetchMops.test.mjs')


//runFetchMopsSpec, 以指定之W_TEST_INSTALLED_CHROME執行fetchMops.test.mjs, 回傳通過、略過與啟動次數
function runFetchMopsSpec(id, value) {
    let fpLog = path.join(fdTmp, `${id}-launch.log`)
    let fpJson = path.join(fdTmp, `${id}.json`)
    let env = { ...process.env, CHROME_PATH: process.execPath, W_TEST_LAUNCH_LOG: fpLog }
    delete env.W_TEST_INSTALLED_CHROME
    //此類除錯變數會使w-playwright於呼叫替身前即拒絕, 令啟動次數失真; 子行程不帶(不影響W_PLAYWRIGHT_LOGON_GUARD)
    for (let k of ['PWDEBUG', 'npm_config_pwdebug', 'npm_package_config_pwdebug', 'SELENIUM_REMOTE_URL']) {
        delete env[k]
    }
    if (value !== undefined) {
        env.W_TEST_INSTALLED_CHROME = value
    }
    spawnSync(process.execPath, ['--import', urlPreload, fpMocha, fpSpec, '--timeout', '60000', '--reporter', 'json', '--reporter-option', `output=${fpJson}`], {
        env,
        encoding: 'utf8',
        windowsHide: true,
        timeout: 90000,
    })
    let { passes, pending, failures } = JSON.parse(fs.readFileSync(fpJson, 'utf8')).stats
    let launches = fs.existsSync(fpLog) ? fs.readFileSync(fpLog, 'utf8').split('\n').filter((v) => v === 'launch').length : 0
    return { passes, pending, failures, launches }
}


describe('unit-fetchMopsOptIn(安裝版Chrome之案例須明示開啟)', function() {

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdTmp, { recursive: true })
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        let fdParent = path.dirname(fdTmp)
        if (fs.readdirSync(fdParent).length === 0) {
            fs.rmdirSync(fdParent)
        }
    })

    it('未設定W_TEST_INSTALLED_CHROME或非"1"時, 2個Chrome案例略過且不啟動瀏覽器', function() {
        let r = [
            runFetchMopsSpec('unset', undefined),
            runFetchMopsSpec('zero', '0'),
            runFetchMopsSpec('word', 'true'),
        ]
        let w = { passes: 2, pending: 2, failures: 0, launches: 0 }
        let rr = [w, w, w]
        assert.strict.deepEqual(r, rr)
    })

    it('W_TEST_INSTALLED_CHROME=1時2個Chrome案例執行並經w-playwright啟動', function() {
        //啟動由前置模組拒絕, 故該2案失敗; 此案只驗確實執行且各啟動1次
        let r = runFetchMopsSpec('on', '1')
        let rr = { passes: 2, pending: 0, failures: 2, launches: 2 }
        assert.strict.deepEqual(r, rr)
    })

})
