import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLoggerState, processLocation } from '../lib/eta-logger.mjs'

const location = {
  tripId: 1,
  lat: -6.93,
  lng: 107.77,
  stops: [
    { stop_id: 10, lat: -6.93, lng: 107.77 },
    { stop_id: 11, lat: -6.92, lng: 107.77 },
  ],
  waypoints: null,
}

for (const source of ['field', 'simulated']) {
  test(`simpan prediksi dengan sumber ${source}`, async () => {
    const predictions = []
    const prisma = {
      trips: { update: async () => {} },
      bus_locations: { findMany: async () => [] },
      eta_logs: {
        create: async ({ data }) => {
          predictions.push(data)
          return { id: 42 }
        },
      },
    }
    const state = createLoggerState()

    await processLocation(prisma, { ...location, state, source })

    assert.equal(predictions.length, 1)
    assert.equal(predictions[0].source, source)
    assert.equal(state.get(location.tripId).openLogId, 42)
  })
}

const invalidSources = [
  ['hilang', {}],
  ['null', { source: null }],
  ['kosong', { source: '' }],
  ['salah ketik', { source: 'simluated' }],
  ['huruf besar', { source: 'FIELD' }],
  ['spasi tambahan', { source: 'simulated ' }],
  ['angka', { source: 1 }],
]

for (const [label, input] of invalidSources) {
  test(`tolak sumber ${label} sebelum akses basis data`, async () => {
    const databaseAccesses = []
    const prisma = new Proxy({}, {
      get(_, model) {
        databaseAccesses.push(model)
        throw new Error('Basis data tidak boleh diakses untuk sumber yang tidak valid.')
      },
    })
    const state = createLoggerState()

    await assert.rejects(processLocation(prisma, { ...location, state, ...input }), {
      name: 'TypeError',
      message: 'Sumber prediksi ETA harus field atau simulated.',
    })

    assert.deepEqual(databaseAccesses, [])
    assert.equal(state.size, 0)
  })
}
