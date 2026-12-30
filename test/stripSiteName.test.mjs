import assert from 'assert/strict'
import stripSiteName from '../src/stripSiteName.mjs'


//對應: README〈Text fields〉標題結尾之站名須有分隔符(_、-、|、｜或空白)才去除
describe('stripSiteName', function() {

    let names = ['站名', '站名二']

    it('分隔符後之站名與分隔符一併去除, 連續之分隔符全部去除', function() {
        let r = ['甲_站名', '甲-站名', '甲|站名', '甲｜站名', '甲 站名', '甲\u3000站名', '甲 - 站名', '甲 _|｜- 站名二'].map((v) => stripSiteName(v, names))
        assert.deepEqual(r, Array(8).fill('甲'))
    })

    it('沒有分隔符者、標題恰為站名者與去除後為空者維持原文', function() {
        let vs = ['關於站名', '站名', '_站名', ' - 站名', '站名_甲', '甲', '']
        assert.deepEqual(vs.map((v) => stripSiteName(v, names)), vs)
    })

    it('只去除結尾之一個站名, 標題中間之站名與分隔符照留', function() {
        assert.equal(stripSiteName('站名_甲-乙_站名', names), '站名_甲-乙')
        assert.equal(stripSiteName('甲_站名_站名', names), '甲_站名')
    })

})
