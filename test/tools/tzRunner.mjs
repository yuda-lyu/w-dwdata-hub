//runInTz之子行程入口: node tzRunner.mjs <模組路徑> <引數陣列JSON>
import { pathToFileURL } from 'url'


let fn = (await import(pathToFileURL(process.argv[2]).href)).default
let inputs = JSON.parse(process.argv[3])
let results = inputs.map((v) => {
    if (v !== null && typeof v === 'object' && typeof v.dateMs === 'number') {
        return fn(new Date(v.dateMs))
    }
    return fn(v)
})
let offsets = [new Date(2026, 0, 1).getTimezoneOffset(), new Date(2026, 6, 1).getTimezoneOffset()]
process.stdout.write(JSON.stringify({ offsets, results }))
