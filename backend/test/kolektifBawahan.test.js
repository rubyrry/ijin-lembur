import test from 'node:test'
import assert from 'node:assert/strict'
import { daftarBawahanRantai } from '../src/helpers/rantaiAtasan.js'

test('daftarBawahanRantai mencakup bawahan langsung & tidak langsung lintas departemen, tidak mencakup atasan sendiri', async () => {
    const data = [
        { nik: 'BOSS', atasan: null, jab_kode: 'MGR', jab_nama: 'MANAGER' },
        { nik: 'ASMORO', atasan: 'BOSS', jab_kode: 'SPV', jab_nama: 'SUPERVISOR' },
        { nik: 'OZY', atasan: 'ASMORO', jab_kode: 'STF', jab_nama: 'STAFF' },
        { nik: 'SUB_OZY', atasan: 'OZY', jab_kode: 'OPR', jab_nama: 'OPERATOR' },
        { nik: 'REKAN', atasan: 'BOSS', jab_kode: 'SPV', jab_nama: 'SUPERVISOR' },
    ]
    const mockConn = {
        async query(_sql, params) {
            const set = new Set(params)
            return [data.filter((d) => set.has(d.atasan)).map(({ nik, jab_kode, jab_nama }) => ({ nik, jab_kode, jab_nama }))]
        },
    }

    const bawahanAsmoro = await daftarBawahanRantai(mockConn, 'ASMORO')
    assert.deepEqual(bawahanAsmoro.sort(), ['OZY', 'SUB_OZY'])
    assert.ok(!bawahanAsmoro.includes('BOSS'))
    assert.ok(!bawahanAsmoro.includes('REKAN'))
    assert.ok(!bawahanAsmoro.includes('ASMORO'))

    const bolehSet = new Set(['ASMORO', ...bawahanAsmoro])
    assert.equal(bolehSet.has('OZY'), true)
    assert.equal(bolehSet.has('SUB_OZY'), true)
    assert.equal(bolehSet.has('ASMORO'), true)
    assert.equal(bolehSet.has('BOSS'), false)
    assert.equal(bolehSet.has('REKAN'), false)
})
