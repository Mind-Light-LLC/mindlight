import { Aws, CfnOutput, CustomResource, RemovalPolicy, Stack } from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cr from 'aws-cdk-lib/custom-resources';

/**
 * Sovereign single-organization AWS CDK stack for 501(c)(3) nonprofits.
 *
 * Designed to run comfortably inside an annual AWS Nonprofit Credit grant ($1,000-$5,000/yr)
 * with customer-managed KMS encryption, optional private VPC Amazon Bedrock, and support for
 * either a fresh Aurora Serverless v2 Postgres cluster or an existing organization RDS database.
 */
export class NonprofitSovereignStack extends Stack {
  /**
   * @param {import('constructs').Construct} scope
   * @param {string} id
   * @param {{
   *   organizationSlug: string;
   *   databaseMode?: 'provision-aurora' | 'existing-rds';
   *   dbSchema?: string;
   *   philMode?: 'off' | 'bedrock';
   * } & import('aws-cdk-lib').StackProps} props
   */
  constructor(scope, id, props) {
    super(scope, id, props);

    const slug = String(props?.organizationSlug ?? '')
      .trim()
      .toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(slug)) {
      throw new Error(
        `Invalid organizationSlug "${props?.organizationSlug}": use 2-31 lowercase letters, digits, or hyphens.`,
      );
    }

    const databaseMode = props.databaseMode ?? 'provision-aurora';
    const dbSchema = (props.dbSchema ?? 'mindlight').trim() || 'mindlight';
    const philMode = props.philMode ?? 'off';

    this.kmsKey = new kms.Key(this, 'SovereignKmsKey', {
      alias: `alias/mindlight-${slug}-sovereign`,
      description: `Customer-managed KMS key for Mind Light (${slug}) documents and database encryption.`,
      enableKeyRotation: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    this.documentVault = new s3.Bucket(this, 'DocumentVault', {
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: this.kmsKey,
      bucketKeyEnabled: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    if (databaseMode === 'provision-aurora') {
      this.vpc = new ec2.Vpc(this, 'SovereignVpc', {
        maxAzs: 2,
        natGateways: 0,
        subnetConfiguration: [
          {
            name: 'IsolatedData',
            subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
            cidrMask: 24,
          },
        ],
      });

      this.databaseCluster = new rds.DatabaseCluster(this, 'GovernedPostgres', {
        engine: rds.DatabaseClusterEngine.auroraPostgres({
          version: rds.AuroraPostgresEngineVersion.VER_16_4,
        }),
        writer: rds.ClusterInstance.serverlessV2('Writer'),
        serverlessV2MinCapacity: 0.5,
        serverlessV2MaxCapacity: 2,
        defaultDatabaseName: 'mindlight',
        storageEncrypted: true,
        storageEncryptionKey: this.kmsKey,
        vpc: this.vpc,
        vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
        deletionProtection: true,
        removalPolicy: RemovalPolicy.RETAIN,
      });

      new CfnOutput(this, 'DatabaseEndpoint', {
        value: this.databaseCluster.clusterEndpoint.hostname,
        description: 'Private Aurora Serverless v2 Postgres endpoint inside the sovereign VPC.',
      });
    }

    if (philMode === 'bedrock') {
      this.bedrockRole = new iam.Role(this, 'PhilBedrockRuntimeRole', {
        assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
        description: 'Invoke-only Amazon Bedrock role for private VPC Phil.',
      });

      this.bedrockRole.addToPolicy(
        new iam.PolicyStatement({
          sid: 'InvokeApprovedBedrockModelsOnly',
          effect: iam.Effect.ALLOW,
          actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
          resources: [
            `arn:${Aws.PARTITION}:bedrock:${Aws.REGION}::foundation-model/anthropic.claude-*`,
            `arn:${Aws.PARTITION}:bedrock:${Aws.REGION}:${Aws.ACCOUNT_ID}:inference-profile/*`,
          ],
        }),
      );

      // Guarantee zero model prompt or completion logging in the nonprofit's AWS account.
      const disableLogging = new cr.AwsCustomResource(this, 'DisableBedrockInvocationLogging', {
        onCreate: {
          service: 'Bedrock',
          action: 'deleteModelInvocationLoggingConfiguration',
          physicalResourceId: cr.PhysicalResourceId.of('mindlight-bedrock-logging-off'),
        },
        onUpdate: {
          service: 'Bedrock',
          action: 'deleteModelInvocationLoggingConfiguration',
          physicalResourceId: cr.PhysicalResourceId.of('mindlight-bedrock-logging-off'),
        },
        policy: cr.AwsCustomResourcePolicy.fromStatements([
          new iam.PolicyStatement({
            actions: ['bedrock:DeleteModelInvocationLoggingConfiguration'],
            resources: ['*'],
          }),
        ]),
      });
      void CustomResource;
      void disableLogging;

      new CfnOutput(this, 'PhilBedrockRoleArn', {
        value: this.bedrockRole.roleArn,
        description: 'IAM role ARN for private Amazon Bedrock inference (PHIL_MODE=bedrock).',
      });
    }

    new CfnOutput(this, 'KmsKeyArn', {
      value: this.kmsKey.keyArn,
      description: 'Customer-managed KMS key ARN owned by this organization.',
    });
    new CfnOutput(this, 'DocumentVaultBucket', {
      value: this.documentVault.bucketName,
      description: 'Encrypted S3 bucket for grant packets, audits, and uploaded files.',
    });
    new CfnOutput(this, 'DatabaseMode', {
      value: databaseMode,
      description: 'Active database topology (provision-aurora or existing-rds).',
    });
    new CfnOutput(this, 'DatabaseSchema', {
      value: dbSchema,
      description: 'Target Postgres schema for Mind Light tables and overlays.',
    });
    new CfnOutput(this, 'PhilMode', {
      value: philMode,
      description: 'Active Phil AI runtime mode (off = Plain Mode, bedrock = private AWS Bedrock).',
    });
  }
}
