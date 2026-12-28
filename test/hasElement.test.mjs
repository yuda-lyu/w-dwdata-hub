import assert from 'assert/strict'
import hasElement from '../src/hasElement.mjs'


describe('hasElement', function() {

    it('依CSS選擇器判斷元素存在與否, 不受class先後與其他屬性影響', function() {
        let html = '<div id="x" class="b a"><ul class="list fix" data-page="1"></ul></div>'
        let r = [
            hasElement(html, 'div.a'),
            hasElement(html, 'ul.list'),
            hasElement(html, 'ul.a, ul.fix'),
            hasElement(html, 'ul.a'),
            hasElement(html, 'li'),
            hasElement('', 'div'),
        ]
        assert.deepEqual(r, [true, true, true, false, false, false])
    })

})
