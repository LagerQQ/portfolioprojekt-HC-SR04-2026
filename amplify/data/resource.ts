//import { type ClientSchema, a, defineData, defineFunction } from "@aws-amplify/backend";
import { type ClientSchema, a, defineData } from "@aws-amplify/backend";
import { graphqlIoTCoreTelemetry } from '../functions/graphqlIoTCoreTelemetry/resource';
import { graphqlIoTCoreStatus } from '../functions/graphqlIoTCoreStatus/resource';
import { pollSmhi } from '../jobs/pollSmhi/resource';
import { updateDeviceShadow } from '../functions/updateDeviceShadow/resource';
import { storeDeviceShadow } from '../functions/storeDeviceShadow/resource';

const schema = a.schema({

  Devices: a
    .model({
      device_id: a.string().required(),
      owner: a.string().required(),
      device_type: a.string().required(),
      status: a.string(),
      webhook_url: a.string(),
      webhook_telemetry_enabled: a.boolean(),
      webhook_status_enabled: a.boolean(),
      shadow_desired: a.json(),
      shadow_reported: a.json(),
    })
    .identifier(['device_id'])
    .authorization((allow) => [
      allow.owner(),
    ]),

  Telemetry: a
    .model({
      device_id: a.string().required(),
      timestamp: a.string().required(),
      temperature: a.float(),
      humidity: a.float(),
      distanceCm: a.float(),
      owner: a.string().required()
    })
    .identifier(['device_id', 'timestamp'])
    //.identifier(['device_id'])
    .authorization((allow) => [
      allow.owner(),
    ]),

  UpdateDeviceShadow: a
    .mutation()
    .arguments({
      device_id: a.string().required(),
      sendInterval: a.integer().required(),
    })
    .returns(a.string())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(updateDeviceShadow)),

}).authorization((allow) => [
  allow.resource(graphqlIoTCoreTelemetry).to(['query', 'mutate']),
  allow.resource(graphqlIoTCoreStatus).to(['query', 'mutate']),
  allow.resource(pollSmhi).to(['query', 'mutate']),
  allow.resource(updateDeviceShadow).to(['query', 'mutate']),
  allow.resource(storeDeviceShadow).to(['query', 'mutate'])
]);



export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
  },
});

/*== STEP 2 ===============================================================
Go to your frontend source code. From your client-side code, generate a
Data client to make CRUDL requests to your table. (THIS SNIPPET WILL ONLY
WORK IN THE FRONTEND CODE FILE.)

Using JavaScript or Next.js React Server Components, Middleware, Server
Actions or Pages Router? Review how to generate Data clients for those use
cases: https://docs.amplify.aws/gen2/build-a-backend/data/connect-to-API/
=========================================================================*/

/*
"use client"
import { generateClient } from "aws-amplify/data";
import type { Schema } from "@/amplify/data/resource";

const client = generateClient<Schema>() // use this Data client for CRUDL requests
*/

/*== STEP 3 ===============================================================
Fetch records from the database and use them in your frontend component.
(THIS SNIPPET WILL ONLY WORK IN THE FRONTEND CODE FILE.)
=========================================================================*/

/* For example, in a React component, you can use this snippet in your
  function's RETURN statement */
// const { data: todos } = await client.models.Todo.list()

// return <ul>{todos.map(todo => <li key={todo.id}>{todo.content}</li>)}</ul>
