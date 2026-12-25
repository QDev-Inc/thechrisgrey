import type { ResponsiveImageSource } from '../components/ResponsiveImage';
import cloudPractitioner from '../assets/aws-certs/cloud-practitioner.webp?responsive';
import aiPractitioner from '../assets/aws-certs/ai-practitioner.webp?responsive';
import solutionsArchitectAssociate from '../assets/aws-certs/solutions-architect-associate.webp?responsive';
import developerAssociate from '../assets/aws-certs/developer-associate.webp?responsive';
import cloudopsEngineerAssociate from '../assets/aws-certs/cloudops-engineer-associate.webp?responsive';
import dataEngineerAssociate from '../assets/aws-certs/data-engineer-associate.webp?responsive';
import machineLearningEngineerAssociate from '../assets/aws-certs/machine-learning-engineer-associate.webp?responsive';
import solutionsArchitectProfessional from '../assets/aws-certs/solutions-architect-professional.webp?responsive';
import devopsEngineerProfessional from '../assets/aws-certs/devops-engineer-professional.webp?responsive';
import generativeAiDeveloperProfessional from '../assets/aws-certs/generative-ai-developer-professional.webp?responsive';
import generativeAiDeveloperProfessionalEarlyAdopter from '../assets/aws-certs/generative-ai-developer-professional-early-adopter.webp?responsive';
import securitySpecialty from '../assets/aws-certs/security-specialty.webp?responsive';
import aiBusinessStrategist from '../assets/aws-certs/ai-business-strategist.webp?responsive';
import aiBusinessStrategistEarlyAdopter from '../assets/aws-certs/ai-business-strategist-early-adopter.webp?responsive';

/**
 * AWS Certifications Christian holds, in AWS's own level order. The single
 * source for the badge wall on /aws, the About-page credential entry and the
 * EducationalOccupationalCredential JSON-LD, so the three cannot disagree.
 *
 * Badge artwork is AWS's own, kept in its issued colours (400px WebP
 * masters, served through ?responsive at 240 and 400px).
 */
export type AwsCertificationLevel = 'Foundational' | 'Associate' | 'Professional' | 'Specialty' | 'Business';

export interface AwsCertification {
  id: string;
  /** Official name, without the "AWS Certified" prefix. */
  name: string;
  level: AwsCertificationLevel;
  badge: ResponsiveImageSource;
  /** Early Adopter badge, issued to people who passed during the launch window. */
  earlyAdopterBadge?: ResponsiveImageSource;
}

export const AWS_CERTIFICATION_LEVELS: AwsCertificationLevel[] = [
  'Foundational',
  'Associate',
  'Professional',
  'Specialty',
  'Business',
];

export const AWS_CERTIFICATIONS: AwsCertification[] = [
  {
    id: 'cloud-practitioner',
    name: 'Cloud Practitioner',
    level: 'Foundational',
    badge: cloudPractitioner,
  },
  {
    id: 'ai-practitioner',
    name: 'AI Practitioner',
    level: 'Foundational',
    badge: aiPractitioner,
  },
  {
    id: 'solutions-architect-associate',
    name: 'Solutions Architect',
    level: 'Associate',
    badge: solutionsArchitectAssociate,
  },
  {
    id: 'developer-associate',
    name: 'Developer',
    level: 'Associate',
    badge: developerAssociate,
  },
  {
    id: 'cloudops-engineer-associate',
    name: 'CloudOps Engineer',
    level: 'Associate',
    badge: cloudopsEngineerAssociate,
  },
  {
    id: 'data-engineer-associate',
    name: 'Data Engineer',
    level: 'Associate',
    badge: dataEngineerAssociate,
  },
  {
    id: 'machine-learning-engineer-associate',
    name: 'Machine Learning Engineer',
    level: 'Associate',
    badge: machineLearningEngineerAssociate,
  },
  {
    id: 'solutions-architect-professional',
    name: 'Solutions Architect',
    level: 'Professional',
    badge: solutionsArchitectProfessional,
  },
  {
    id: 'devops-engineer-professional',
    name: 'DevOps Engineer',
    level: 'Professional',
    badge: devopsEngineerProfessional,
  },
  {
    id: 'generative-ai-developer-professional',
    name: 'Generative AI Developer',
    level: 'Professional',
    badge: generativeAiDeveloperProfessional,
    earlyAdopterBadge: generativeAiDeveloperProfessionalEarlyAdopter,
  },
  {
    id: 'security-specialty',
    name: 'Security',
    level: 'Specialty',
    badge: securitySpecialty,
  },
  {
    id: 'ai-business-strategist',
    name: 'AI Business Strategist',
    level: 'Business',
    badge: aiBusinessStrategist,
    earlyAdopterBadge: aiBusinessStrategistEarlyAdopter,
  },
];

/**
 * The name AWS prints on the certificate: "AWS Certified Solutions Architect -
 * Professional". Foundational and Business certifications carry no level suffix.
 */
export const awsCertificationTitle = (certification: AwsCertification) =>
  certification.level === 'Foundational' || certification.level === 'Business'
    ? `AWS Certified ${certification.name}`
    : `AWS Certified ${certification.name} - ${certification.level}`;

/** Certifications grouped by level, in level order, skipping levels with none. */
export const awsCertificationsByLevel = (certifications: AwsCertification[] = AWS_CERTIFICATIONS) =>
  AWS_CERTIFICATION_LEVELS.map((level) => ({
    level,
    certifications: certifications.filter((certification) => certification.level === level),
  })).filter((group) => group.certifications.length > 0);
