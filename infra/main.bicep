// =============================================================================
// Bloomii Cloud Backbone — main infrastructure (Bicep)
//
// Provisions the Azure backbone for the Bloomii Schematic Sketcher hardware
// intelligence platform. Hardware-engineering scope only.
//
// Security posture:
//  - A user-assigned Managed Identity is used by the API + Function App for ALL
//    data-plane access (Blob, Queue, Search, OpenAI, Document Intelligence,
//    Key Vault). No keys in app settings.
//  - Key Vault is RBAC-enabled; the database URL is stored as a secret.
//  - Storage/Search/Cognitive local auth (keys) can be disabled post-deploy.
//
// Scope: resource group. Deploy with:
//   az deployment group create -g <rg> -f infra/main.bicep -p @infra/parameters.dev.json
// =============================================================================

targetScope = 'resourceGroup'

@description('Short prefix for resource names (3-10 lowercase alphanumerics).')
@minLength(3)
@maxLength(10)
param namePrefix string = 'bloomii'

@description('Environment tag/name.')
@allowed([ 'dev', 'staging', 'prod' ])
param environmentName string = 'dev'

@description('Primary location for all resources.')
param location string = resourceGroup().location

@description('PostgreSQL administrator login.')
param postgresAdminLogin string = 'bloomiiadmin'

@description('PostgreSQL administrator password.')
@secure()
param postgresAdminPassword string

@description('PostgreSQL compute SKU. Burstable B1ms is the cheapest dev tier.')
param postgresSkuName string = 'Standard_B1ms'

@description('PostgreSQL compute tier.')
@allowed([ 'Burstable', 'GeneralPurpose', 'MemoryOptimized' ])
param postgresSkuTier string = 'Burstable'

@description('PostgreSQL availability zone. Empty string lets Azure pick a zone with capacity.')
param postgresAvailabilityZone string = ''

@description('Region for PostgreSQL. May differ from the main location to work around regional capacity limits (e.g. Burstable capacity shortage).')
param postgresLocation string = location

@description('Chat model deployment name (configurable for cost control).')
param openAiChatDeployment string = 'gpt-5-nano'

@description('Chat model + version to deploy.')
param openAiChatModel string = 'gpt-5-nano'
param openAiChatModelVersion string = '2025-08-07'

@description('Deployment SKU for the chat model. gpt-5 family requires GlobalStandard.')
@allowed([ 'Standard', 'GlobalStandard', 'DataZoneStandard' ])
param openAiChatSku string = 'GlobalStandard'

@description('Embedding model deployment name.')
param openAiEmbeddingDeployment string = 'text-embedding-3-small'
param openAiEmbeddingModel string = 'text-embedding-3-small'
param openAiEmbeddingModelVersion string = '1'

@description('Deployment SKU for the embedding model. GlobalStandard is broadly available.')
@allowed([ 'Standard', 'GlobalStandard', 'DataZoneStandard' ])
param openAiEmbeddingSku string = 'GlobalStandard'

@description('Container image for the API app. Defaults to a public placeholder until the real backend image is built into ACR.')
param apiImage string = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'

@description('Container image for the background worker app.')
param workerImage string = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'

@description('Ingress target port for the API container (80 for the placeholder image, 8000 for the FastAPI image).')
param apiTargetPort int = 80

@description('Comma-separated list of allowed CORS origins for the API (add the deployed frontend URL here).')
param corsOrigins string = 'http://localhost:5173,http://localhost:5174'

@description('Azure AI Search SKU. basic is the smallest production tier (cost aware).')
@allowed([ 'free', 'basic', 'standard' ])
param searchSku string = 'basic'

@description('Model capacity (K tokens/min) — keep low to control cost.')
param openAiChatCapacity int = 10
param openAiEmbeddingCapacity int = 10

var tags = {
  application: 'bloomii-schematic-sketcher'
  scope: 'hardware-engineering'
  environment: environmentName
}

var suffix = uniqueString(resourceGroup().id, namePrefix, environmentName)
var storageName = toLower('${namePrefix}st${substring(suffix, 0, 8)}')
var searchName = toLower('${namePrefix}-search-${substring(suffix, 0, 6)}')
var kvName = toLower('${namePrefix}-kv-${substring(suffix, 0, 6)}')
var openAiName = toLower('${namePrefix}-openai-${substring(suffix, 0, 6)}')
var docIntelName = toLower('${namePrefix}-docint-${substring(suffix, 0, 6)}')
var postgresName = toLower('${namePrefix}-pg-${substring(suffix, 0, 6)}')
var caeName = '${namePrefix}-cae-${environmentName}'
var apiAppName = '${namePrefix}-api-${substring(suffix, 0, 6)}'
var workerAppName = '${namePrefix}-worker-${substring(suffix, 0, 6)}'
var acrName = toLower('${namePrefix}acr${substring(suffix, 0, 8)}')
var miName = '${namePrefix}-id-${environmentName}'
var lawName = '${namePrefix}-law-${environmentName}'
var appInsightsName = '${namePrefix}-appi-${environmentName}'
var artifactContainer = 'bloomii-artifacts'
var jobQueueName = 'bloomii-jobs'

// Built-in role definition IDs
var roleStorageBlobContributor = 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'
var roleStorageQueueContributor = '974c5e8b-45b9-4653-ba55-5f855dd0fb88'
var roleSearchIndexContributor = '8ebe5a00-799e-43f5-93ac-243d3dce84a7'
var roleSearchServiceContributor = '7ca78c08-252a-4471-8644-bb5ff32d4ba0'
var roleOpenAiUser = '5e0bd9bd-7b93-4f28-af87-19fc36ad61bd'
var roleCognitiveServicesUser = 'a97b65f3-24c7-4388-baec-2e87135dc908'
var roleKeyVaultSecretsUser = '4633458b-17de-408a-b874-0445c86b69e6'
var roleAcrPull = '7f951dda-4ed3-4680-a7ca-43fe172d538d'

// ------------------------------------------------------------- identity ------
resource managedIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: miName
  location: location
  tags: tags
}

// ------------------------------------------------------ observability --------
resource law 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: lawName
  location: location
  tags: tags
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: appInsightsName
  location: location
  tags: tags
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: law.id
  }
}

// --------------------------------------------------------------- storage -----
resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  tags: tags
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource artifactsContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: artifactContainer
  properties: { publicAccess: 'None' }
}

resource queueService 'Microsoft.Storage/storageAccounts/queueServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource jobsQueue 'Microsoft.Storage/storageAccounts/queueServices/queues@2023-05-01' = {
  parent: queueService
  name: jobQueueName
}

// -------------------------------------------------------------- key vault ----
resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: kvName
  location: location
  tags: tags
  properties: {
    sku: { family: 'A', name: 'standard' }
    tenantId: subscription().tenantId
    enableRbacAuthorization: true
    enableSoftDelete: true
    enablePurgeProtection: true
  }
}

// -------------------------------------------------------------- database -----
resource postgres 'Microsoft.DBforPostgreSQL/flexibleServers@2023-06-01-preview' = {
  name: postgresName
  location: postgresLocation
  tags: tags
  sku: {
    name: postgresSkuName
    tier: postgresSkuTier
  }
  properties: {
    version: '16'
    administratorLogin: postgresAdminLogin
    administratorLoginPassword: postgresAdminPassword
    availabilityZone: postgresAvailabilityZone
    storage: { storageSizeGB: 32 }
    backup: { backupRetentionDays: 7, geoRedundantBackup: 'Disabled' }
    highAvailability: { mode: 'Disabled' }
  }
}

resource postgresDb 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2023-06-01-preview' = {
  parent: postgres
  name: 'bloomii'
}

// Allow Azure services to reach the flexible server (tighten for prod).
resource postgresFirewall 'Microsoft.DBforPostgreSQL/flexibleServers/firewallRules@2023-06-01-preview' = {
  parent: postgres
  name: 'AllowAzureServices'
  properties: { startIpAddress: '0.0.0.0', endIpAddress: '0.0.0.0' }
}

// Store the connection string as a Key Vault secret (never in app settings).
resource dbUrlSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'database-url'
  properties: {
    value: 'postgresql://${postgresAdminLogin}:${postgresAdminPassword}@${postgres.properties.fullyQualifiedDomainName}:5432/bloomii?sslmode=require'
  }
}

// ---------------------------------------------------------------- search -----
resource search 'Microsoft.Search/searchServices@2024-03-01-preview' = {
  name: searchName
  location: location
  tags: tags
  sku: { name: searchSku }
  properties: {
    replicaCount: 1
    partitionCount: 1
    hostingMode: 'default'
    authOptions: { aadOrApiKey: { aadAuthFailureMode: 'http401WithBearerChallenge' } }
    semanticSearch: 'free'
  }
}

// ---------------------------------------------- azure openai / foundry -------
resource openAi 'Microsoft.CognitiveServices/accounts@2024-10-01' = {
  name: openAiName
  location: location
  tags: tags
  kind: 'OpenAI'
  sku: { name: 'S0' }
  properties: {
    customSubDomainName: openAiName
    publicNetworkAccess: 'Enabled'
    disableLocalAuth: true
  }
}

resource chatDeployment 'Microsoft.CognitiveServices/accounts/deployments@2024-10-01' = {
  parent: openAi
  name: openAiChatDeployment
  sku: { name: openAiChatSku, capacity: openAiChatCapacity }
  properties: {
    model: { format: 'OpenAI', name: openAiChatModel, version: openAiChatModelVersion }
  }
}

resource embeddingDeployment 'Microsoft.CognitiveServices/accounts/deployments@2024-10-01' = {
  parent: openAi
  name: openAiEmbeddingDeployment
  dependsOn: [ chatDeployment ]
  sku: { name: openAiEmbeddingSku, capacity: openAiEmbeddingCapacity }
  properties: {
    model: { format: 'OpenAI', name: openAiEmbeddingModel, version: openAiEmbeddingModelVersion }
  }
}

// --------------------------------------------- document intelligence ---------
resource docIntel 'Microsoft.CognitiveServices/accounts@2024-10-01' = {
  name: docIntelName
  location: location
  tags: tags
  kind: 'FormRecognizer'
  sku: { name: 'S0' }
  properties: {
    customSubDomainName: docIntelName
    publicNetworkAccess: 'Enabled'
    disableLocalAuth: true
  }
}

// ------------------------------------------------------- backend API ---------
// Hosted on Azure Container Apps (consumption) — no dedicated VM quota needed.
// Provisioned with a public placeholder image; replace with the real backend
// image after infra is up (see scripts / DEPLOYMENT_STATUS_DEV.md).

// Container registry for the backend image (pulled by the Managed Identity).
resource acr 'Microsoft.ContainerRegistry/registries@2023-11-01-preview' = {
  name: acrName
  location: location
  tags: tags
  sku: { name: 'Basic' }
  properties: {
    adminUserEnabled: false
  }
}

resource raAcrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acr.id, managedIdentity.id, roleAcrPull)
  scope: acr
  properties: {
    principalId: managedIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleAcrPull)
  }
}

var registryConfig = [
  {
    server: acr.properties.loginServer
    identity: managedIdentity.id
  }
]

// Plain environment variables shared by API + worker.
var baseEnv = [
  { name: 'ENVIRONMENT', value: environmentName }
  { name: 'CORS_ORIGINS', value: corsOrigins }
  { name: 'AZURE_CLIENT_ID', value: managedIdentity.properties.clientId }
  { name: 'AZURE_KEY_VAULT_URL', value: keyVault.properties.vaultUri }
  { name: 'AZURE_STORAGE_ACCOUNT', value: storage.name }
  { name: 'AZURE_STORAGE_CONTAINER', value: artifactContainer }
  { name: 'AZURE_STORAGE_QUEUE_NAME', value: jobQueueName }
  { name: 'AZURE_AI_SEARCH_ENDPOINT', value: 'https://${search.name}.search.windows.net' }
  { name: 'AZURE_AI_SEARCH_INDEX_PREFIX', value: 'bloomii' }
  { name: 'AZURE_OPENAI_ENDPOINT', value: openAi.properties.endpoint }
  { name: 'AZURE_OPENAI_DEPLOYMENT', value: openAiChatDeployment }
  { name: 'AZURE_OPENAI_EMBEDDING_DEPLOYMENT', value: openAiEmbeddingDeployment }
  { name: 'AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT', value: docIntel.properties.endpoint }
  { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsights.properties.ConnectionString }
  { name: 'MCP_ENABLED', value: 'true' }
  { name: 'MCP_ALLOW_WRITE_TOOLS', value: 'false' }
]

// DATABASE_URL resolves from Key Vault via the Managed Identity (secretRef).
var databaseEnv = [
  { name: 'DATABASE_URL', secretRef: 'database-url' }
]

var kvSecretRef = [
  {
    name: 'database-url'
    keyVaultUrl: dbUrlSecret.properties.secretUri
    identity: managedIdentity.id
  }
]

// Health probes only apply once the real FastAPI image (port 8000) is deployed;
// the public placeholder image listens on :80 and has no /health endpoint.
var apiProbes = [
  {
    type: 'Liveness'
    httpGet: { path: '/health', port: apiTargetPort }
    initialDelaySeconds: 15
    periodSeconds: 30
    failureThreshold: 3
  }
  {
    type: 'Readiness'
    httpGet: { path: '/health', port: apiTargetPort }
    initialDelaySeconds: 5
    periodSeconds: 10
    failureThreshold: 3
  }
]

// Container Apps managed environment (logs to Log Analytics).
resource containerEnv 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: caeName
  location: location
  tags: tags
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: law.properties.customerId
        sharedKey: law.listKeys().primarySharedKey
      }
    }
  }
}

// API container app (external ingress). Placeholder image listens on :80;
// switch targetPort to 8000 when deploying the real FastAPI image.
resource apiApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: apiAppName
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${managedIdentity.id}': {} }
  }
  dependsOn: [ raKvSecrets, raAcrPull ]
  properties: {
    managedEnvironmentId: containerEnv.id
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: apiTargetPort
        transport: 'auto'
        allowInsecure: false
      }
      secrets: kvSecretRef
      registries: registryConfig
    }
    template: {
      containers: [
        {
          name: 'api'
          image: apiImage
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: concat(baseEnv, databaseEnv)
          probes: apiTargetPort == 8000 ? apiProbes : []
        }
      ]
      scale: { minReplicas: 1, maxReplicas: 2 }
    }
  }
}

// --------------------------------------- ingestion / background worker -------
// Background job processor (no ingress). Same identity + settings as the API.
resource workerApp 'Microsoft.App/containerApps@2024-03-01' = {
  name: workerAppName
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${managedIdentity.id}': {} }
  }
  dependsOn: [ raKvSecrets, raAcrPull ]
  properties: {
    managedEnvironmentId: containerEnv.id
    configuration: {
      activeRevisionsMode: 'Single'
      secrets: kvSecretRef
      registries: registryConfig
    }
    template: {
      containers: [
        {
          name: 'worker'
          image: workerImage
          resources: { cpu: json('0.25'), memory: '0.5Gi' }
          env: concat(baseEnv, databaseEnv)
        }
      ]
      scale: { minReplicas: 1, maxReplicas: 1 }
    }
  }
}

// ---------------------------------------------------------- role grants ------
resource raBlob 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storage.id, managedIdentity.id, roleStorageBlobContributor)
  scope: storage
  properties: {
    principalId: managedIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleStorageBlobContributor)
  }
}

resource raQueue 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storage.id, managedIdentity.id, roleStorageQueueContributor)
  scope: storage
  properties: {
    principalId: managedIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleStorageQueueContributor)
  }
}

resource raSearchIndex 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(search.id, managedIdentity.id, roleSearchIndexContributor)
  scope: search
  properties: {
    principalId: managedIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleSearchIndexContributor)
  }
}

resource raSearchService 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(search.id, managedIdentity.id, roleSearchServiceContributor)
  scope: search
  properties: {
    principalId: managedIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleSearchServiceContributor)
  }
}

resource raOpenAi 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(openAi.id, managedIdentity.id, roleOpenAiUser)
  scope: openAi
  properties: {
    principalId: managedIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleOpenAiUser)
  }
}

resource raDocIntel 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(docIntel.id, managedIdentity.id, roleCognitiveServicesUser)
  scope: docIntel
  properties: {
    principalId: managedIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleCognitiveServicesUser)
  }
}

resource raKvSecrets 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(keyVault.id, managedIdentity.id, roleKeyVaultSecretsUser)
  scope: keyVault
  properties: {
    principalId: managedIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleKeyVaultSecretsUser)
  }
}

// ----------------------------------------------------------------- outputs ---
output apiUrl string = 'https://${apiApp.properties.configuration.ingress.fqdn}'
output workerAppName string = workerApp.name
output managedIdentityClientId string = managedIdentity.properties.clientId
output storageAccount string = storage.name
output searchEndpoint string = 'https://${search.name}.search.windows.net'
output openAiEndpoint string = openAi.properties.endpoint
output documentIntelligenceEndpoint string = docIntel.properties.endpoint
output keyVaultUri string = keyVault.properties.vaultUri
output appInsightsConnectionString string = appInsights.properties.ConnectionString
output acrLoginServer string = acr.properties.loginServer
