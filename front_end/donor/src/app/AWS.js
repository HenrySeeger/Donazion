import axios from 'axios'
import AxiosMockAdapter from 'axios-mock-adapter'

export const awsInstance = axios.create({
  baseURL: 'https://homeupdrc8.execute-api.us-east-2.amazonaws.com/prod/donazion'
})

export const mockAwsInstance = new AxiosMockAdapter(awsInstance, { delayResponse: 0 })

const centerA = { name: 'TEST Center A', address: '100 Institute Rd, Worcester, MA' }
const centerB = { name: 'TEST Center B', address: '1 Main St, Worcester, MA' }
const centersByItem = { 9001: [centerA], 9002: [centerA, centerB] }

mockAwsInstance.onPost('/searchDonationCentersByWishlist').reply((config) => {
  const { iid } = JSON.parse(config.data)
  if (!Number.isInteger(Number(iid))) {
    return [200, { statusCode: 400, body: JSON.stringify({ error: 'A numeric item id (iid) is required.' }) }]
  }
  return [200, { statusCode: 200, body: JSON.stringify({ donationCenters: centersByItem[iid] ?? [] }) }]
})

mockAwsInstance.onPost('/listCategoryItems').reply(200, {
  statusCode: 200,
  body: JSON.stringify({ items: [
    { iid: 9002, itemName: 'TEST Blanket', categoryName: 'TEST Clothing', lowerPriceValue: 5, upperPriceValue: 20 },
    { iid: 9001, itemName: 'TEST Winter Coat', categoryName: 'TEST Clothing', lowerPriceValue: 10, upperPriceValue: 40 },
    { iid: 9003, itemName: 'TEST Coffee Maker', categoryName: 'TEST Appliances', lowerPriceValue: 8, upperPriceValue: 30 },
  ] })
})

const manyCenters = Array.from({ length: 12 }, (_, i) => ({
  name: `TEST Center ${i + 1}`,
  address: `${i + 1} Main St, Worcester, MA 01609`,
  inventoryCount: 0,
  inventoryValue: 0
}))

mockAwsInstance.onPost('/listDonationCenters').reply(200, {
  statusCode: 200,
  body: JSON.stringify(manyCenters)
})

mockAwsInstance.onPost('/completeBoxDonation').reply((config) => {
  const { donationCenterName, items } = JSON.parse(config.data)
  if (!donationCenterName || !Array.isArray(items) || items.length === 0) {
    return [200, { statusCode: 400, body: JSON.stringify({ error: 'The box is empty.' }) }]
  }
  return [200, { statusCode: 200, body: JSON.stringify({
    donationCenterName: donationCenterName,
    itemCount: items.length,
    totalValue: items.reduce((total, item) => total + item.value, 0)
  }) }]
})

// Disable mock responses and use the live AWS API.
 mockAwsInstance.restore()