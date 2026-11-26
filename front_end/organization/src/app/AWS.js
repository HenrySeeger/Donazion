import axios from 'axios';
import AxiosMockAdapter from 'axios-mock-adapter';

export const awsInstance = axios.create({
  baseURL: 'https://homeupdrc8.execute-api.us-east-2.amazonaws.com/prod/donazion/'
});

export const mockAwsInstance = new AxiosMockAdapter(awsInstance, { delayResponse: 0 });

// mockAwsInstance.restore();   /* Uncomment this line to disable all interceptions by mock instances */

mockAwsInstance.onGet("/orgShowDashboard").reply(200, {
  numDonationCenters: 24,
  numItems: 5928,
  avgItemsPerDonationCenter: 174.35,
  totalInventoryValue: 212322.86,
  avgInventoryValuePerDonationCenter: 6224.79,
  numCategories: 5,
  numCategoryItems: 53,
  lowestLow: 1.25,
  highestHigh: 83.00
})

mockAwsInstance.onGet("/listDonationCenters").reply(200, [
  {
    "name" : "Donation Center #1",
    "inventoryCount" : 1,
    "inventoryValue" : 10
  },
  {
    "name" : "Donation Center #2",
    "inventoryCount" : 2,
    "inventoryValue" : 20
  },
  {
    "name" : "Donation Center #3",
    "inventoryCount" : 3,
    "inventoryValue" : 30
  },
  {
    "name" : "Donation Center #4",
    "inventoryCount" : 4,
    "inventoryValue" : 40
  },
  {
    "name" : "Donation Center #5",
    "inventoryCount" : 5,
    "inventoryValue" : 50
  },
  {
    "name" : "Donation Center #6",
    "inventoryCount" : 6,
    "inventoryValue" : 60
  },
  {
    "name" : "Donation Center #7",
    "inventoryCount" : 7,
    "inventoryValue" : 70
  },
  {
    "name" : "Donation Center #8",
    "inventoryCount" : 8,
    "inventoryValue" : 80
  },
  {
    "name" : "Donation Center #9",
    "inventoryCount" : 9,
    "inventoryValue" : 90
  },
  {
    "name" : "Donation Center #10",
    "inventoryCount" : 10,
    "inventoryValue" : 100
  },
  {
    "name" : "Donation Center #11",
    "inventoryCount" : 11,
    "inventoryValue" : 110
  },
  {
    "name" : "Donation Center #12",
    "inventoryCount" : 12,
    "inventoryValue" : 120
  },
])

mockAwsInstance.onGet("/catalogItems").reply(200, [
  {
    name : "Household Goods",
    CID : 1,
    items : 
      [
        {
          IID : 1,
          name : "Towel",
          low : 4.35,
          high : 15.0
        },
        {
          IID : 2,
          name : "Blanket",
          low : 3.0,
          high : 16.0
        }
      ]
  },
  {
    name : "Appliances",
    CID : 2,
    items : 
      [
        {
          IID : 3,
          name : "Air Conditioner",
          low : 21,
          high : 93
        },
        {
          IID : 6,
          name : "Gas Stove",
          low : 52,
          high : 130
        }
      ]
  },
  {
    name: "Furniture",
    CID : 3,
    items : 
      [
        {
          IID : 4,
          name : "Chest",
          low : 26.0,
          high : 99.0
        },
        {
          IID : 5,
          name : "Coffee Table",
          low : 16.0,
          high : 67.0
        }
      ]
  }
])