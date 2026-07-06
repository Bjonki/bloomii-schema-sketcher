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

@description('Chat model deployment name (configurable for cost control).')
param openAiChatDeployment string = 'gpt-4o-mini'

@description('Chat model + version to deploy.')
param openAiChatModel string = 'gpt-4o-mini'
param openAiChatModelVersion string = '2024-07-18'

@description('Embedding model deployment name.')
param openAiEmbeddingDeployment string = 'text-embedding-3-small'
param openAiEmbeddingModel string = 'text-embedding-3-small'
param openAiEmbeddingModelVersion string = '1'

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
var apiPlanName = '${namePrefix}-api-plan-${environmentName}'
var apiAppName = '${namePrefix}-api-${substring(suffix, 0, 6)}'
var funcAppName = '${namePrefix}-func-${substring(suffix, 0, 6)}'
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
  location: location
  tags: tags
  sku: {
    name: 'Standard_B1ms'
    tier: 'Burstable'
  }
  properties: {
    version: '16'
    administratorLogin: postgresAdminLogin
    administratorLoginPassword: postgresAdminPassword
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
  sku: { name: 'Standard', capacity: openAiChatCapacity }
  properties: {
    model: { format: 'OpenAI', name: openAiChatModel, version: openAiChatModelVersion }
  }
}

resource embeddingDeployment 'Microsoft.CognitiveServices/accounts/deployments@2024-10-01' = {
  parent: openAi
  name: openAiEmbeddingDeployment
  dependsOn: [ chatDeployment ]
  sku: { name: 'Standard', capacity: openAiEmbeddingCapacity }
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
resource apiPlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: apiPlanName
  location: location
  tags: tags
  sku: { name: 'B1', tier: 'Basic' }
  kind: 'linux'
  properties: { reserved: true }
}

var commonAppSettings = [
  { name: 'ENVIRONMENT', value: environmentName }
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
  { name: 'DATABASE_URL', value: '@Microsoft.KeyVault(SecretUri=${dbUrlSecret.properties.secretUri})' }
  { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsights.properties.ConnectionString }
  { name: 'MCP_ENABLED', value: 'true' }
  { name: 'MCP_ALLOW_WRITE_TOOLS', value: 'false' }
]

resource apiApp 'Microsoft.Web/sites@2023-12-01' = {
  name: apiAppName
  location: location
  tags: tags
  kind: 'app,linux'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${managedIdentity.id}': {} }
  }
  properties: {
    serverFarmId: apiPlan.id
    httpsOnly: true
    keyVaultReferenceIdentity: managedIdentity.id
    siteConfig: {
      linuxFxVersion: 'PYTHON|3.11'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      appCommandLine: 'uvicorn app.main:app --host 0.0.0.0 --port 8000'
      appSettings: commonAppSettings
    }
  }
}

// --------------------------------------- ingestion / background functions ----
resource funcApp 'Microsoft.Web/sites@2023-12-01' = {
  name: funcAppName
  location: location
  tags: tags
  kind: 'functionapp,linux'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${managedIdentity.id}': {} }
  }
  properties: {
    serverFarmId: apiPlan.id
    httpsOnly: true
    keyVaultReferenceIdentity: managedIdentity.id
    siteConfig: {
      linuxFxVersion: 'PYTHON|3.11'
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      appSettings: concat(commonAppSettings, [
        { name: 'FUNCTIONS_EXTENSION_VERSION', value: '~4' }
        { name: 'FUNCTIONS_WORKER_RUNTIME', value: 'python' }
        { name: 'AzureWebJobsStorage__accountName', value: storage.name }
        { name: 'AzureWebJobsStorage__credential', value: 'managedidentity' }
        { name: 'AzureWebJobsStorage__clientId', value: managedIdentity.properties.clientId }
      ])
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
output apiUrl string = 'https://${apiApp.properties.defaultHostName}'
output functionAppName string = funcApp.name
output managedIdentityClientId string = managedIdentity.properties.clientId
output storageAccount string = storage.name
output searchEndpoint string = 'https://${search.name}.search.windows.net'
output openAiEndpoint string = openAi.properties.endpoint
output documentIntelligenceEndpoint string = docIntel.properties.endpoint
output keyVaultUri string = keyVault.properties.vaultUri
output appInsightsConnectionString string = appInsights.properties.ConnectionString
