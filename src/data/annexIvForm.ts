/**
 * Structural schema for the default Annex IV qualification form, aligned to the
 * pilot capture (qualification-form.json): field labels, citations, optional
 * markers, placeholders/help, row counts and the full option lists (values,
 * labels, taxonomy definitions and select groups). Current/selected answers are
 * deliberately NOT included — values come from the project's own answers.
 */
export interface SelectOption {
    value: string;
    label?: string;
    title?: string;
    group?: string;
    disabled?: boolean;
}

export interface FormFieldSpec {
    key: string;
    name?: string;
    id?: string;
    label?: string;
    questionText?: string;
    citation?: string;
    optional?: string;
    fieldType?: string;
    required: boolean;
    placeholder?: string;
    help?: string;
    maxLength?: number;
    rows?: number;
    accept?: string;
    widget?: string;
    taxonomyKey?: string;
    ariaLabel?: string;
    containerLabel?: string;
    inputType?: string;
    selectId?: string;
    options?: SelectOption[];
    section?: string;
    annexPoint?: string;
}

export const ANNEX_IV_FILE_FIELD: FormFieldSpec = {
  "key": "document",
  "id": "document",
  "label": "Document",
  "questionText": "Document",
  "fieldType": "file upload",
  "required": false,
  "accept": ".pdf,.docx,.txt,.md,.markdown"
};

export const ANNEX_IV_IDENTIFICATION_FIELDS: FormFieldSpec[] = [
  {
    "key": "systemName",
    "name": "systemName",
    "id": "systemName",
    "label": "System name",
    "questionText": "System name",
    "citation": "Annex IV 1(a)",
    "fieldType": "text input",
    "required": true,
    "placeholder": "e.g. ShelfScan Vision",
    "inputType": "text"
  },
  {
    "key": "systemVersion",
    "name": "systemVersion",
    "id": "systemVersion",
    "label": "System release",
    "questionText": "System release",
    "citation": "Annex IV 1(a)",
    "fieldType": "text input",
    "required": true,
    "placeholder": "e.g. 2.4.0",
    "inputType": "text"
  },
  {
    "key": "company",
    "name": "company",
    "id": "company",
    "label": "Company (provider)",
    "questionText": "Company (provider)",
    "citation": "Annex IV 1(a); Art 3(3)",
    "fieldType": "text input",
    "required": true,
    "placeholder": "e.g. Acme Retail Technologies",
    "inputType": "text"
  },
  {
    "key": "providerTerm",
    "name": "providerTerm",
    "id": "providerTerm",
    "label": "Provider type",
    "questionText": "Provider type",
    "fieldType": "select dropdown",
    "required": false,
    "help": "Only public bodies have a term here. Leave it empty for a company.",
    "options": [
      {
        "value": "",
        "label": "Not chosen"
      },
      {
        "value": "EducationalInstitution",
        "label": "Educational Institution",
        "title": "Educational institution at any level"
      },
      {
        "value": "EmergencyHealthCareProvider",
        "label": "Emergency Healthcare Provider",
        "title": "Refer to emergency healthcare providers"
      },
      {
        "value": "EmergencyServiceProvider",
        "label": "Emergency Service Provider",
        "title": "Provider of emergency first response services"
      },
      {
        "value": "EUAgency",
        "label": "EU Agency",
        "title": "Union agency"
      },
      {
        "value": "EUBody",
        "label": "EU Body",
        "title": "Union body"
      },
      {
        "value": "EUInstitution",
        "label": "EU Institution",
        "title": "Union institution"
      },
      {
        "value": "EUOffice",
        "label": "EU Office",
        "title": "EU office"
      },
      {
        "value": "FireBrigade",
        "label": "Fire Brigade",
        "title": "Refers to fire department"
      },
      {
        "value": "JudicialAuthority",
        "label": "Judicial Authority",
        "title": "An authority to administer justice"
      },
      {
        "value": "JudicialAuthorityAgent",
        "label": "Judicial Authority Agent",
        "title": "An entity that acts on behalf on judicial authorities"
      },
      {
        "value": "LawEnforcementAuthority",
        "label": "Law Enforcement Authority",
        "title": "Law enforcement authority means: (a) any public authority competent for the prevention, investigation, detection or prosecution of criminal offences or the execution of criminal penalties, including the safeguarding against and the prevention of threats to public security; or (b) any other body or entity entrusted by Member State law to exercise public authority and public powers for the purposes of the prevention, investigation, detection or prosecution of criminal offences or the execution of criminal penalties, including the safeguarding against and the prevention of threats to public security."
      },
      {
        "value": "LawEnforcementAuthorityAgent",
        "label": "Law Enforcement Authority Agent",
        "title": "An entity that acts on behalf of law enforcement authorities."
      },
      {
        "value": "MedicalAidProvider",
        "label": "Medical Aid Provider",
        "title": "Entity that provides medical aid"
      },
      {
        "value": "Police",
        "label": "Police",
        "title": "Police"
      },
      {
        "value": "PublicAuthority",
        "label": "Public Authority",
        "title": "Refers to public authorities and bodies."
      },
      {
        "value": "PublicAuthorityAgent",
        "label": "Public Authority Agent",
        "title": "An entity that acts on behalf of public authorities."
      },
      {
        "value": "VocationalTrainingInstitution",
        "label": "Vocational Training Institution",
        "title": "Vocational training institution at any level"
      }
    ]
  },
  {
    "key": "systemType",
    "name": "systemType",
    "id": "systemType",
    "label": "Type of AI system",
    "questionText": "Type of AI system",
    "citation": "Art 3(1)",
    "fieldType": "select dropdown",
    "required": false,
    "options": [
      {
        "value": "",
        "label": "Not chosen"
      },
      {
        "value": "AGI",
        "label": "Artificial General Intelligence",
        "title": "Type of AI system that addresses a broad range of tasks with a satisfactory level of performance."
      },
      {
        "value": "CognitiveComputing",
        "label": "Cognitive Computing",
        "title": "Category of AI systems that enables people and machines to interact more naturally."
      },
      {
        "value": "ExpertSystem",
        "label": "Expert System",
        "title": "AI system that accumulates, combines and encapsulates knowledge provided by a human expert or experts in a specific domain to infer solutions to problems."
      },
      {
        "value": "GeneralAI",
        "label": "General AI",
        "title": "Type of AI system that addresses a broad range of tasks with a satisfactory level of performance."
      },
      {
        "value": "IndustrialRobot",
        "label": "Industrial Robot",
        "title": "A robot for use in industrial automation applications."
      },
      {
        "value": "IntelligentControlSystem",
        "label": "Intelligent Control System",
        "title": "An AI-based control system"
      },
      {
        "value": "IoTSystem",
        "label": "IoT System",
        "title": "A system providing functionalities of IoT."
      },
      {
        "value": "MultiAgentSystem",
        "label": "Multi Agent System",
        "title": "A system consisting of multiple AI agents."
      },
      {
        "value": "NarrowAI",
        "label": "Narrow AI",
        "title": "Type of AI system that is focused on defined tasks to address a specific problem."
      },
      {
        "value": "NaturalLanguageProcessingSystem",
        "label": "Natural Language Processing System",
        "title": "Information processing based upon natural language understanding or natural language generation."
      },
      {
        "value": "Robot",
        "label": "Robot",
        "title": "An automation system with actuators that performs intended tasks in the physical world, by means of sensing its environment and a software control system."
      },
      {
        "value": "ServiceRobot",
        "label": "Service Robot",
        "title": "A robot in personal use or professional use that performs useful tasks for humans or equipment."
      },
      {
        "value": "SocialRobot",
        "label": "Social Robot",
        "title": "Robots with social interaction functions."
      }
    ]
  },
  {
    "key": "purpose",
    "name": "purpose",
    "id": "purpose",
    "label": "Intended purpose",
    "questionText": "Intended purpose",
    "citation": "Art 3(12); Annex III",
    "fieldType": "select dropdown",
    "required": false,
    "options": [
      {
        "value": "",
        "label": "Not chosen"
      },
      {
        "value": "AllocatingTasks",
        "label": "Allocating Tasks",
        "title": "Assignment of tasks to persons"
      },
      {
        "value": "ApplyingTheLawToFacts",
        "label": "Applying The Law To Facts",
        "title": "Applying the law to a concrete set of facts"
      },
      {
        "value": "AssessingAccessibleLevelOfEducation",
        "label": "Assessing Accessible Level Of Education",
        "title": "Assessing the appropriate level of education that an individual will be able to access"
      },
      {
        "value": "AssessingCreditworthiness",
        "label": "Assessing Creditworthiness",
        "title": "Evaluation the creditworthiness of natural persons or establishing their credit score"
      },
      {
        "value": "AssessingHealthRisk",
        "label": "Assessing Health Risk",
        "title": "Assessing health risk posed by a person"
      },
      {
        "value": "AssessingLevelOfEducation",
        "label": "Assessing Level Of Education",
        "title": "Assessing the appropriate level of education that an individual will receive"
      },
      {
        "value": "AssessingPastCriminalBehaviour",
        "label": "Assessing Past Criminal Behaviour",
        "title": "Assessing past criminal behaviour of natural persons or groups"
      },
      {
        "value": "AssessingPeopleRelatedRisk",
        "label": "Assessing People Related Risk",
        "title": "Assessing a risk, e.g. a security risk, a risk of irregular migration, or a health risk, posed by a natural person"
      },
      {
        "value": "AssessingPersonalityTraits",
        "label": "Assessing Personality Traits",
        "title": "Assessing personality of natural persons or groups"
      },
      {
        "value": "AssessingRiskOfBecomingVictimOfCrime",
        "label": "Assessing Risk For Potential Victims Of Criminal Offences",
        "title": "Assessing risk of a natural person becoming the victim of criminal offences"
      },
      {
        "value": "AssessingRiskOfIrregularImmigration",
        "label": "Assessing Risk Of Irregular Immigration",
        "title": "Assessing risk of irregular immigration posed by a person"
      },
      {
        "value": "AssessingRiskOfOffending",
        "label": "Assessing Risk Of Offending",
        "title": "Assessing the risk of a natural person offending"
      },
      {
        "value": "AssessingRiskOfReoffending",
        "label": "Assessing Risk Of Reoffending",
        "title": "Assessing the risk of a natural person re-offending"
      },
      {
        "value": "AssessingSecurityRisk",
        "label": "Assessing Security Risk",
        "title": "Assess security risk posed by a person"
      },
      {
        "value": "Assessment",
        "label": "Assessment",
        "title": "Assessment and evaluation"
      },
      {
        "value": "AssigningPersonsToEducationalInstitutions",
        "label": "Assigning Persons To Educational Institutions",
        "title": "Assigning natural persons to educational institutions at all levels."
      },
      {
        "value": "AssigningPersonsToVocationalTrainingInstitutions",
        "label": "Assigning Persons To Vocational Training Institutions",
        "title": "Assigning natural persons to vocational training institutions at all levels."
      },
      {
        "value": "Categorisation",
        "label": "Categorisation",
        "title": "Assigning natural persons to specific categories"
      },
      {
        "value": "ClassificationOfPeople",
        "label": "Classification Of People",
        "title": "The classification of natural persons or groups of persons over a certain period of time"
      },
      {
        "value": "ClassifyingEmergencyCall",
        "label": "Classifying Emergency Call",
        "title": "Classifying emergency calls by natural persons"
      },
      {
        "value": "ContentGeneration",
        "label": "Content Generation",
        "title": "Generation or manipulation of audio content"
      },
      {
        "value": "CreatingFacialRecognitionDatabase",
        "label": "Creating Facial Recognition Database",
        "title": "Creating facial recognition databases"
      },
      {
        "value": "DecisionMaking",
        "label": "Decision Making",
        "title": "Generation of decisions"
      },
      {
        "value": "DeepFakeDetection",
        "label": "Deep Fake Detection",
        "title": "Dectection of content that is generated using deep fake"
      },
      {
        "value": "DetectingCriminalOffences",
        "label": "Detecting Criminal Offences",
        "title": "Detection of criminal offences"
      },
      {
        "value": "DetectingEmotionalState",
        "label": "Detecting Emotional State",
        "title": "Detection of the emotional state of a natural person"
      },
      {
        "value": "DetectingIndividuals",
        "label": "Detecting Individuals",
        "title": "Detecting natural persons"
      },
      {
        "value": "DetectingLies",
        "label": "Detecting Lies",
        "title": "Dectecting lies"
      },
      {
        "value": "DetectingNon-AuthenticDocument",
        "label": "Detecting Non Authentic Document",
        "title": "Detection of non-authentic documents"
      },
      {
        "value": "DetectingProhibitedBehaviourDuringTest",
        "label": "Detecting Prohibited Behaviour During Test",
        "title": "Detecting prohibited behaviour during tests"
      },
      {
        "value": "Detection",
        "label": "Detection",
        "title": "Purposes related to detecting"
      },
      {
        "value": "DeterminingAccessToEducationalInstitutions",
        "label": "Determining Access To Educational Institutions",
        "title": "Determining access to educational institutions all levels."
      },
      {
        "value": "DeterminingAccessToVocationalTrainingInstitutions",
        "label": "Determining Access To Vocational Training Institutions",
        "title": "Determining access to vocational training institutions all levels."
      },
      {
        "value": "DeterminingAdmissionToEducationalInstitutions",
        "label": "Determining Admission To Educational Institutions",
        "title": "Determining admission to educational institutions at all levels."
      },
      {
        "value": "DeterminingAdmissionToVocationalTrainingInstitutions",
        "label": "Determining Admission To Vocational Training Institutions",
        "title": "Determining admission to vocational training institutions at all levels."
      },
      {
        "value": "DeterminingCreditScore",
        "label": "Determining Credit Score",
        "title": "Determining credit score of a person"
      },
      {
        "value": "DiscoveringCrimePatterns",
        "label": "Discovering Crime Patterns",
        "title": "Identifying unkown patterns of crime"
      },
      {
        "value": "DiscoveringCrimeRelationships",
        "label": "Discovering Crime Relationships",
        "title": "Discovering hidden relationships related to crime"
      },
      {
        "value": "EmergencyTriage",
        "label": "Emergency Triage",
        "title": "Emergency triaging"
      },
      {
        "value": "EvaluatingEligibilityforHealthCareServices",
        "label": "Evaluating Eligibility For Healthcare Services",
        "title": "Evaluating the eligibility of natural persons for healthcare services"
      },
      {
        "value": "EvaluatingEligibilityForPublicAssistanceServices",
        "label": "Evaluating Eligibility For Public Assistance Services",
        "title": "Evaluating the eligibility of natural persons for essential public assistance benefits and services, including healthcare services,"
      },
      {
        "value": "EvaluatingEmergencyCall",
        "label": "Evaluating Emergency Call",
        "title": "Evaluating emergency calls by natural persons"
      },
      {
        "value": "EvaluatingEmployeeBehaviour",
        "label": "Evaluating Employee Behaviour",
        "title": "Evaluating the behaviour of persons in work-related relationships."
      },
      {
        "value": "EvaluatingEmployeePerformance",
        "label": "Evaluating Employee Performance",
        "title": "Evaluating the performance of persons in work-related relationships."
      },
      {
        "value": "EvaluatingJobCandidates",
        "label": "Evaluating Job Candidates",
        "title": "Evaluation of job candidates"
      },
      {
        "value": "EvaluatingJobInterview",
        "label": "Evaluating Job Interview",
        "title": "Evaluation of job interviews"
      },
      {
        "value": "EvaluatingLearningOutcomes",
        "label": "Evaluating Learning Outcomes",
        "title": "Evaluating learning outcomes, including when those outcomes are used to steer the learning process of natural persons in educational and vocational training institutions or programmes at all levels."
      },
      {
        "value": "EvaluatingReliabilityOfEvidenceInInvestigationOfCriminalOffences",
        "label": "Evaluating Reliability Of Evidence In Investigation Of Criminal Offences",
        "title": "Evaluation of the reliability of evidence in the course of investigation of criminal offences"
      },
      {
        "value": "EvaluatingReliabilityOfEvidenceInMigrationRelatedApplications",
        "label": "Evaluating Reliability Of Evidence In Migration Related Applications",
        "title": "Assessments of the reliability of evidence in the examination of applications for asylum, visa or residence permits and for associated complaints with regard to the eligibility of the natural persons applying for a status"
      },
      {
        "value": "EvaluatingReliabilityOfEvidenceInProsecutionOfCriminalOffences",
        "label": "Evaluating Reliability Of Evidence In Prosecution Of Criminal Offences",
        "title": "Evaluation of the reliability of evidence in the course of prosecution of criminal offences"
      },
      {
        "value": "EvaluationOfPeople",
        "label": "Evaluation Of People",
        "title": "The evaluation of natural persons or groups of persons over a certain period of time"
      },
      {
        "value": "ExaminingApplication",
        "label": "Examining Application",
        "title": "Purposes related to examining an application"
      },
      {
        "value": "ExaminingAsylumApplication",
        "label": "Examining Asylum Application",
        "title": "Examining asylum application"
      },
      {
        "value": "ExaminingMigrationRelatedComplaints",
        "label": "Examining Migration Related Complaints",
        "title": "Examining compliats related to migration"
      },
      {
        "value": "ExaminingResidencePermitsApplication",
        "label": "Examining Residence Permits Application",
        "title": "Examining residence permit application"
      },
      {
        "value": "ExaminingVisaApplication",
        "label": "Examining Visa Application",
        "title": "Examining visa application"
      },
      {
        "value": "ExpandingFacialRecognitionDatabase",
        "label": "Expanding Facial Recognition Database",
        "title": "Expanding facial recognition databases"
      },
      {
        "value": "GeneratingAudioContent",
        "label": "Generating Audio Content",
        "title": "Generation or manipulation of audio content"
      },
      {
        "value": "GeneratingImageContent",
        "label": "Generating Image Content",
        "title": "Generation or manipulation of image content"
      },
      {
        "value": "GeneratingVideoContent",
        "label": "Generating Video Content",
        "title": "Generation or manipulation of video content"
      },
      {
        "value": "GrantingHealthCareServices",
        "label": "Granting Health Care Services",
        "title": "Granting natural persons healthcare services"
      },
      {
        "value": "GrantingPublicAssistanceServices",
        "label": "Granting Public Assistance Services",
        "title": "Granting natural persons essential public assistance benefits and services"
      },
      {
        "value": "HealthInsurancePricing",
        "label": "Health Insurance Pricing",
        "title": "Pricing in relation to natural persons in the case of health insurance"
      },
      {
        "value": "HealthInsuranceRiskAssessment",
        "label": "Health Insurance Risk Assessment",
        "title": "Risk assessment in relation to natural persons in the case of health insurance"
      },
      {
        "value": "IdentiftyingIndividuals",
        "label": "Identiftying Individuals",
        "title": "Identifying natural persons"
      },
      {
        "value": "IndividualRiskAssessment",
        "label": "Individual Risk Assessment",
        "title": "Assessing the risk of a natural person for offending or reoffending or the risk for potential victims of criminal offences"
      },
      {
        "value": "Influencing",
        "label": "Influencing",
        "title": "Purpose of influencing"
      },
      {
        "value": "InfluencingElectionOutcome",
        "label": "Influencing Election Outcome",
        "title": "Influencing the outcome of an election."
      },
      {
        "value": "InfluencingReferendumOutcome",
        "label": "Influencing Referendum Outcome",
        "title": "Influencing the outcome of a referendum."
      },
      {
        "value": "InfluencingVotingBehaviour",
        "label": "Influencing Voting Behaviour",
        "title": "Purpose of influencing voting behaviour of people"
      },
      {
        "value": "InterpretingFacts",
        "label": "Interpreting Facts",
        "title": "Interpreting facts"
      },
      {
        "value": "InterpretingLaw",
        "label": "Interpreting Law",
        "title": "Interpreting the law"
      },
      {
        "value": "InvestigatingCriminalOffences",
        "label": "Investigating Criminal Offences",
        "title": "Investigation of criminal offences"
      },
      {
        "value": "JobApplicationAnalysis",
        "label": "Job Application Analysis",
        "title": "Analysis of job applications"
      },
      {
        "value": "JobApplicationFiltering",
        "label": "Job Application Filtering",
        "title": "Filtering applications for recruitment or selection of natural persons"
      },
      {
        "value": "JobApplicationScreening",
        "label": "Job Application Screening",
        "title": "Screening job applications"
      },
      {
        "value": "KnowledgeReasoning",
        "label": "Knowledge Reasoning",
        "title": "Capturing knowledge and acquiring new knowledge"
      },
      {
        "value": "LifeInsurancePricing",
        "label": "Life Insurance Pricing",
        "title": "Pricing in relation to natural persons in the case of life insurance"
      },
      {
        "value": "LifeInsuranceRiskAssessment",
        "label": "Life Insurance Risk Assessment",
        "title": "Risk assessment in relation to natural persons in the case of life insurance"
      },
      {
        "value": "MakingContractTerminationDecision",
        "label": "Making Contract Termination Decision",
        "title": "Making Contract Termination Decision"
      },
      {
        "value": "MakingDecisionOnTermsOfWorkRelatedRelations",
        "label": "Making Decision On Terms Of Work-Related Relations",
        "title": "Making decisions affecting terms of work-related relationships"
      },
      {
        "value": "MakingPromotionDecision",
        "label": "Making Promotion Decision",
        "title": "Making decisions on promotion"
      },
      {
        "value": "Monitoring",
        "label": "Monitoring",
        "title": "Observing and keeping track of something"
      },
      {
        "value": "MonitoringEmployeeBehaviour",
        "label": "Monitoring Employee Behaviour",
        "title": "Monitoring the behaviour of persons in work-related relationships."
      },
      {
        "value": "MonitoringEmployeePerformance",
        "label": "Monitoring Employee Performance",
        "title": "Monitoring the performance of persons in work-related relationships"
      },
      {
        "value": "MonitoringProhibitedBehaviourDuringTest",
        "label": "Monitoring Prohibited Behaviour During Test",
        "title": "Monitoring prohibited behaviour during tests"
      },
      {
        "value": "PerformingBackgroundCheck",
        "label": "Performing Background Check",
        "title": "Performing background checks"
      },
      {
        "value": "PlacingTargetedJobAdvert",
        "label": "Placing Targeted Job Advert",
        "title": "Placing targeted job advertisments"
      },
      {
        "value": "Planning",
        "label": "Planning",
        "title": "Planning purposes"
      },
      {
        "value": "PredictingRiskOfOffending",
        "label": "Predicting Risk Of Offending",
        "title": "Predicting Risk of Committing a Criminal Offence"
      },
      {
        "value": "PrioritisationOfEmergencyService",
        "label": "Prioritisation Of Emergency Service",
        "title": "Establishing priority in the dispatching of emergency first response services, including by firefighters and medical aid"
      },
      {
        "value": "ProducingRecommendation",
        "label": "Producing Recommendation",
        "title": "Producing meaningful recommendations to users of the system"
      },
      {
        "value": "ProsecutingCriminalOffences",
        "label": "Prosecuting Criminal Offences",
        "title": "Prosecution of criminal offences"
      },
      {
        "value": "ReclaimingHealthCareServices",
        "label": "Reclaiming Health Care Services",
        "title": "Reclaiming natural persons healthcare services"
      },
      {
        "value": "ReclaimingPublicAssistanceServices",
        "label": "Reclaiming Public Assistance Services",
        "title": "Reclaiming essential public assistance benefits and services"
      },
      {
        "value": "RecognisingEmotions",
        "label": "Recognising Emotions",
        "title": "Recognising emotions of a natural person"
      },
      {
        "value": "RecognisingIndividuals",
        "label": "Recognising Individuals",
        "title": "Recognising natural persons"
      },
      {
        "value": "Recruiting",
        "label": "Recruiting",
        "title": "Recruiting people for a job"
      },
      {
        "value": "ReducingHealthCareServices",
        "label": "Reducing Health Care Services",
        "title": "Reducing natural persons healthcare services"
      },
      {
        "value": "ReducingPublicAssistanceServices",
        "label": "Reducing Public Assistance Services",
        "title": "Reducing essential public assistance benefits and services"
      },
      {
        "value": "RemoteIdentification",
        "label": "Remote Identification",
        "title": "Refers to the identification of natural persons without their active involvement, typically at a distance"
      },
      {
        "value": "ResearchingFacts",
        "label": "Researching Facts",
        "title": "Researching facts"
      },
      {
        "value": "ResearchingLaw",
        "label": "Researching Law",
        "title": "Researching the law"
      },
      {
        "value": "RevokingHealthCareServices",
        "label": "Revoking Health Care Services",
        "title": "Revoking natural persons healthcare services"
      },
      {
        "value": "RevokingPublicAssistanceServices",
        "label": "Revoking Public Assistance Services",
        "title": "Revoking essential public assistance benefits and services"
      },
      {
        "value": "ServingSafetyFunction",
        "label": "Serving Safety Function",
        "title": "Purpose of providing safety function"
      },
      {
        "value": "ServingSafetyFunctionInManagement",
        "label": "Serving Safety Function In Management",
        "title": "Purpose of providing safety function in management of services"
      },
      {
        "value": "ServingSafetyFunctionInManagementOfCriticalDigitalInfrastructure",
        "label": "Serving Safety Function In Management Of Critical Digital Infrastructure",
        "title": "Purpose of providing safety function in management of critical digital infrastructure"
      },
      {
        "value": "ServingSafetyFunctionInManagementOfRoadTraffic",
        "label": "Serving Safety Function In Management Of Road Traffic",
        "title": "Purpose of providing safety function in management of road traffic"
      },
      {
        "value": "ServingSafetyFunctionInManagementOfTheSupplyOfElectricity",
        "label": "Serving Safety Function In Management Of The Supply Of Electricity",
        "title": "Purpose of providing safety function in management of the supply of electricity"
      },
      {
        "value": "ServingSafetyFunctionInManagementOfTheSupplyOfGas",
        "label": "Serving Safety Function In Management Of The Supply Of Gas",
        "title": "Purpose of providing safety function in management of the supply of gas"
      },
      {
        "value": "ServingSafetyFunctionInManagementOfTheSupplyOfHeating",
        "label": "Serving Safety Function In Management Of The Supply Of Heating",
        "title": "Purpose of providing safety function in management of the supply of heating"
      },
      {
        "value": "ServingSafetyFunctionInManagementOfTheSupplyOfWater",
        "label": "Serving Safety Function In Management Of The Supply Of Water",
        "title": "Purpose of providing safety function in management of the supply of water"
      },
      {
        "value": "ServingSafetyFunctionInOperation",
        "label": "Serving Safety Function In Operation",
        "title": "Purpose of providing safety function in operation of services"
      },
      {
        "value": "ServingSafetyFunctionInOperationOfCriticalDigitalInfrastructure",
        "label": "Serving Safety Function In Operation Of Critical Digital Infrastructure",
        "title": "Purpose of providing safety function in operation of critical digital infrastructure"
      },
      {
        "value": "ServingSafetyFunctionInOperationOfRoadTraffic",
        "label": "Serving Safety Function In Operation Of Road Traffic",
        "title": "Purpose of providing safety function in operation of road traffic"
      },
      {
        "value": "ServingSafetyFunctionInOperationOfTheSupplyOfElectricity",
        "label": "Serving Safety Function In Operation Of The Supply Of Electricity",
        "title": "Purpose of providing safety function in operation of the supply of electricity"
      },
      {
        "value": "ServingSafetyFunctionInOperationOfTheSupplyOfGas",
        "label": "Serving Safety Function In Operation Of The Supply Of Gas",
        "title": "Purpose of providing safety function in operation of the supply of gas"
      },
      {
        "value": "ServingSafetyFunctionInOperationOfTheSupplyOfHeating",
        "label": "Serving Safety Function In Operation Of The Supply Of Heating",
        "title": "Purpose of providing safety function in operation of the supply of heating"
      },
      {
        "value": "ServingSafetyFunctionInOperationOfTheSupplyOfWater",
        "label": "Serving Safety Function In Operation Of The Supply Of Water",
        "title": "Purpose of providing safety function in operation of the supply of water"
      },
      {
        "value": "SettlingDispute",
        "label": "Settling Dispute",
        "title": "Alternative dispute resolution"
      },
      {
        "value": "VerifyingAuthenticityOfTravelDocument",
        "label": "Verifying Authenticity Of Travel Document",
        "title": "Verifying of the authenticity of travel documents and supporting documentation of natural persons and detection of non-authentic documents by checking their security features."
      }
    ]
  },
  {
    "key": "description",
    "name": "description",
    "id": "description",
    "label": "Short description",
    "questionText": "Short description",
    "citation": "Art 3(12); Annex IV 1(a)",
    "fieldType": "textarea",
    "required": true,
    "placeholder": "One or two sentences explaining what the system does. e.g. 'Computer vision system that detects out-of-stock items on retail shelves from in-store camera footage.'",
    "help": "522 / 2000",
    "maxLength": 2000,
    "rows": 3
  },
  {
    "key": "targetUseCase",
    "name": "targetUseCase",
    "id": "targetUseCase",
    "label": "Target use case",
    "questionText": "Target use case",
    "citation": "Art 3(12); Annex IV 1(a)",
    "fieldType": "textarea",
    "required": true,
    "placeholder": "The specific scenario the system is built for. e.g. 'Real-time alerts to store associates when high-velocity SKUs fall below the replenishment threshold.'",
    "rows": 3
  },
  {
    "key": "targetUsers",
    "name": "targetUsers",
    "id": "targetUsers",
    "label": "Target users and people affected",
    "questionText": "Target users and people affected",
    "citation": "Annex IV 2(b); Annex IV 1(g)",
    "fieldType": "textarea",
    "required": true,
    "placeholder": "Who interacts with the system and who is affected by its results. e.g. 'Store associates and shelf-replenishment staff in supermarkets across the EU.'",
    "rows": 2
  },
  {
    "key": "intendedDeployers",
    "name": "intendedDeployers",
    "id": "intendedDeployers",
    "label": "Intended deployers",
    "questionText": "Intended deployers",
    "citation": "Art 3(4); Annex IV 1(h)",
    "fieldType": "textarea",
    "required": true,
    "placeholder": "Who will operate the system day to day. e.g. 'Supermarket chains running the cameras in their own stores.'",
    "rows": 2
  },
  {
    "key": "deployerTerm",
    "name": "deployerTerm",
    "id": "deployerTerm",
    "label": "Deployer type",
    "questionText": "Deployer type",
    "fieldType": "select dropdown",
    "required": false,
    "help": "Only public bodies have a term here. Leave it empty for a company.",
    "options": [
      {
        "value": "",
        "label": "Not chosen"
      },
      {
        "value": "EducationalInstitution",
        "label": "Educational Institution",
        "title": "Educational institution at any level"
      },
      {
        "value": "EmergencyHealthCareProvider",
        "label": "Emergency Healthcare Provider",
        "title": "Refer to emergency healthcare providers"
      },
      {
        "value": "EmergencyServiceProvider",
        "label": "Emergency Service Provider",
        "title": "Provider of emergency first response services"
      },
      {
        "value": "EUAgency",
        "label": "EU Agency",
        "title": "Union agency"
      },
      {
        "value": "EUBody",
        "label": "EU Body",
        "title": "Union body"
      },
      {
        "value": "EUInstitution",
        "label": "EU Institution",
        "title": "Union institution"
      },
      {
        "value": "EUOffice",
        "label": "EU Office",
        "title": "EU office"
      },
      {
        "value": "FireBrigade",
        "label": "Fire Brigade",
        "title": "Refers to fire department"
      },
      {
        "value": "JudicialAuthority",
        "label": "Judicial Authority",
        "title": "An authority to administer justice"
      },
      {
        "value": "JudicialAuthorityAgent",
        "label": "Judicial Authority Agent",
        "title": "An entity that acts on behalf on judicial authorities"
      },
      {
        "value": "LawEnforcementAuthority",
        "label": "Law Enforcement Authority",
        "title": "Law enforcement authority means: (a) any public authority competent for the prevention, investigation, detection or prosecution of criminal offences or the execution of criminal penalties, including the safeguarding against and the prevention of threats to public security; or (b) any other body or entity entrusted by Member State law to exercise public authority and public powers for the purposes of the prevention, investigation, detection or prosecution of criminal offences or the execution of criminal penalties, including the safeguarding against and the prevention of threats to public security."
      },
      {
        "value": "LawEnforcementAuthorityAgent",
        "label": "Law Enforcement Authority Agent",
        "title": "An entity that acts on behalf of law enforcement authorities."
      },
      {
        "value": "MedicalAidProvider",
        "label": "Medical Aid Provider",
        "title": "Entity that provides medical aid"
      },
      {
        "value": "Police",
        "label": "Police",
        "title": "Police"
      },
      {
        "value": "PublicAuthority",
        "label": "Public Authority",
        "title": "Refers to public authorities and bodies."
      },
      {
        "value": "PublicAuthorityAgent",
        "label": "Public Authority Agent",
        "title": "An entity that acts on behalf of public authorities."
      },
      {
        "value": "VocationalTrainingInstitution",
        "label": "Vocational Training Institution",
        "title": "Vocational training institution at any level"
      }
    ]
  },
  {
    "key": "targetSystemTags",
    "name": "targetSystemTags",
    "id": "targetSystemPick",
    "label": "Capabilities",
    "questionText": "Capabilities",
    "citation": "Art 3(1); Annex IV 2(b)",
    "fieldType": "multiselect",
    "required": false,
    "placeholder": "Add a capability…",
    "help": "Add every capability that applies.",
    "widget": "select picker + removable chips",
    "taxonomyKey": "AICapability",
    "selectId": "targetSystemPick",
    "options": [
      {
        "value": "ActionRecognition",
        "label": "Action Recognition",
        "title": "The capability to recognise actions"
      },
      {
        "value": "AudioProcessing",
        "label": "Audio Processing",
        "title": "The capability to process audio recordings."
      },
      {
        "value": "AutomaticSummarisation",
        "label": "Automatic Summarisation",
        "title": "Shortening a portion of natural language content or text while retaining important semantic information."
      },
      {
        "value": "BehaviourAnalysis",
        "label": "Behaviour Analysis",
        "title": "Capability of a system in analysing people's behaviour"
      },
      {
        "value": "BiometricCategorisation",
        "label": "Biometric Categorisation",
        "title": "The capability of the system is assigning natural persons to specific categories based on their biometric data"
      },
      {
        "value": "BiometricIdentification",
        "label": "Biometric Identification",
        "title": "Automated recognition of physical, physiological and behavioural human features such as the face, eye movement, body shape, voice, prosody, gait, posture, heart rate, blood pressure, odour, keystrokes characteristics, for the purpose of establishing an individual’s identity by comparing biometric data of that individual to stored biometric data of individuals in a reference database, irrespective of whether the individual has given its consent or not."
      },
      {
        "value": "BiometricsBasedEmotionRecognition",
        "label": "Biometrics Based Emotion Recognition",
        "title": "Refers to recognisting emtions based on biometrics information"
      },
      {
        "value": "ComputerVision",
        "label": "Computer Vision",
        "title": "Capability of a functional unit to acquire, process and interpret data representing images or video."
      },
      {
        "value": "DialogueManagement",
        "label": "Dialogue Management",
        "title": "Choosing the appropriate next move in a dialogue based on user input, the dialogue history and other contextual knowledge to meet a desired goal"
      },
      {
        "value": "EmotionRecognition",
        "label": "Emotion Recognition",
        "title": "Computationally identifying and categorizing emotions expressed in a piece of text, speech, video or image or combination thereof."
      },
      {
        "value": "FaceRecognition",
        "label": "Face Recognition",
        "title": "Automatic pattern recognition comparing stored images of human faces with the image of an actual face, indicating any matching, if it exists, and any data, if they exist, identifying the person to whom the face belongs."
      },
      {
        "value": "GestureRecognition",
        "label": "Gesture Recognition",
        "title": "The capability of AI system to recognise human gestures."
      },
      {
        "value": "ImageRecognition",
        "label": "Image Recognition",
        "title": "Image classification process that classifies object(s), pattern(s) or concept(s) in an image."
      },
      {
        "value": "LieDetection",
        "label": "Lie Detection",
        "title": "Detecting lies"
      },
      {
        "value": "MachineTranslation",
        "label": "Machine Translation",
        "title": "Automated translation of text or speech from one natural language to another using a computer system."
      },
      {
        "value": "MusicInformationRetrieval",
        "label": "Music Information Retrieval",
        "title": "Retrieving information from music."
      },
      {
        "value": "NamedEntityRecognition",
        "label": "Named Entity Recognition",
        "title": "Recognizing and labelling the denotational names of entities and their categories for sequences of words in a stream of text or speech."
      },
      {
        "value": "ObjectRecognition",
        "label": "Object Recognition",
        "title": "The capability to recognise objects"
      },
      {
        "value": "PartOfSpeechTagging",
        "label": "Part Of Speech Tagging",
        "title": "Assigning a category (e.g. verb, noun, adjective) to a word based on its grammatical properties."
      },
      {
        "value": "PersonalityTraitsAnalysis",
        "label": "Personality Traits Analysis",
        "title": "Capability of a system in determining and analysing people's personality traits"
      },
      {
        "value": "Profiling",
        "label": "Profiling",
        "title": "Any form of automated processing of personal data consisting of the use of personal data to evaluate certain personal aspects relating to a natural person, in particular to analyse or predict aspects concerning that natural person’s performance at work, economic situation, health, personal preferences, interests, reliability, behaviour, location or movements."
      },
      {
        "value": "RealTimeRemoteBiometricIdentification",
        "label": "Real Time Remote Biometric Identification",
        "title": "Capability of capturing of biometric data, the comparison and the identification all occur without a significant delay, comprising not only instant identification, but also limited short delays in order to avoid circumvention"
      },
      {
        "value": "RelationshipExtraction",
        "label": "Relationship Extraction",
        "title": "Identifying relationships among entities mentioned in a text."
      },
      {
        "value": "SensitiveAttributeInference",
        "label": "Sensitive Attribute Inference",
        "title": "The capability of infering sensitive or protected attributes or characteristics"
      },
      {
        "value": "SentimentAnalysis",
        "label": "Sentiment Analysis",
        "title": "Computationally identifying and categorizing opinions expressed in a piece of text, speech or image, to determine a range of feeling such as from positive to negative."
      },
      {
        "value": "SocialScoring",
        "label": "Social Scoring",
        "title": "Capability of an AI system to assign a social score to natural persons or groups of persons over a certain period of time based on their social behaviour or known, inferred or predicted personal or personality characteristics."
      },
      {
        "value": "SoundSourceSeparation",
        "label": "Sound Source Separation",
        "title": "Extracting individual sound from audio recordings."
      },
      {
        "value": "SoundSynthesis",
        "label": "Sound Synthesis",
        "title": "Generation of artificial sound."
      },
      {
        "value": "SpeakerRecognition",
        "label": "Speaker Recognition",
        "title": "Recognising speaker in audio recordings."
      },
      {
        "value": "SpeechRecognition",
        "label": "Speech Recognition",
        "title": "Converting a speech signal to a representation of the content of the speech."
      },
      {
        "value": "SpeechSynthesis",
        "label": "Speech Synthesis",
        "title": "Generation of artificial speech."
      },
      {
        "value": "WebScraping",
        "label": "Web Scraping",
        "title": "Capability of an AI system to extract data from the web."
      }
    ]
  },
  {
    "key": "sectorTags",
    "name": "sectorTags",
    "label": "Application domains",
    "questionText": "Application domains",
    "citation": "Annex III; Annex IV 1(a)",
    "fieldType": "multiselect",
    "required": false,
    "help": "These are the Annex III areas. Leave it empty when none applies.",
    "widget": "toggle chips",
    "taxonomyKey": "Domain",
    "options": [
      {
        "value": "AdministrationOfDemocraticProcesses",
        "label": "Administration Of Democratic Processes",
        "title": "Activities related to administration of democratic processes"
      },
      {
        "value": "AdministrationOfJustice",
        "label": "Administration Of Justice",
        "title": "Activities related to administration of justice."
      },
      {
        "value": "AsylumManagement",
        "label": "Asylum Management",
        "title": "Activities related to asylum management"
      },
      {
        "value": "BorderControlManagement",
        "label": "Border Control Management",
        "title": "Activities related to border control management."
      },
      {
        "value": "CriticalInfrastructure",
        "label": "Critical Infrastructure",
        "title": "Refers to the sector or activities that aim at provision and maintainance of critical services."
      },
      {
        "value": "Education",
        "label": "Education",
        "title": "Indicates the sector that offers education or vocational training at any level or for any profession."
      },
      {
        "value": "Employment",
        "label": "Employment",
        "title": "Refers to employment, workers’ management and access to self-employment."
      },
      {
        "value": "LawEnforcement",
        "label": "Law Enforcement",
        "title": "Activities related to enforcing the law."
      },
      {
        "value": "MigrationManagement",
        "label": "Migration Management",
        "title": "Activities related to managing migration."
      },
      {
        "value": "PrivateService",
        "label": "Private Service",
        "title": "Business of supplying a service by a private body."
      },
      {
        "value": "PublicService",
        "label": "Public Service",
        "title": "Business of supplying a commodity or a service by a govermental or public body."
      }
    ]
  },
  {
    "key": "marketFormTags",
    "name": "marketFormTags",
    "label": "How the system reaches the market",
    "questionText": "How the system reaches the market",
    "citation": "Annex IV 1(d); Art 6(1)",
    "fieldType": "multiselect",
    "required": false,
    "help": "Pick every form that applies.",
    "widget": "toggle chips",
    "taxonomyKey": "Modality",
    "options": [
      {
        "value": "Product",
        "label": "Product",
        "title": "Refers to physical products."
      },
      {
        "value": "SafetyComponent",
        "label": "Safety Component",
        "title": "Component of a product or of an AI system which fulfils a safety function for that product or AI system, or the failure or malfunctioning of which endangers the health and safety of persons or property"
      },
      {
        "value": "Service",
        "label": "Service",
        "title": "Refers to system provided as a service"
      },
      {
        "value": "Software",
        "label": "Software",
        "title": "Refers to a stand alone software system"
      }
    ]
  },
  {
    "key": "localityTags",
    "name": "localityTags",
    "label": "Where the system is used",
    "questionText": "Where the system is used",
    "citation": "Art 3(44); Art 5(1)(f)",
    "fieldType": "multiselect",
    "required": false,
    "help": "The kind of setting it operates in. Leave it empty when none applies.",
    "widget": "toggle chips",
    "taxonomyKey": "LocalityOfUse",
    "options": [
      {
        "value": "EducationalSetting",
        "label": "Educational Setting",
        "title": "Environment where educational activities occur, including education institutions."
      },
      {
        "value": "PubliclyAccessibleSpace",
        "label": "Publicly Accessible Space",
        "title": "Any publicly or privately owned physical place accessible to an undetermined number of natural persons, regardless of whether certain conditions for access may apply, and regardless of the potential capacity restrictions."
      },
      {
        "value": "Workplace",
        "label": "Workplace",
        "title": "Place of work"
      }
    ]
  }
];

export const ANNEX_IV_COMPONENT_FIELDS: FormFieldSpec[] = [
  {
    "key": "name",
    "name": "component:0:name",
    "id": "component:0:name",
    "label": "Name",
    "questionText": "Name",
    "fieldType": "text input",
    "required": true,
    "placeholder": "e.g. Scoring model",
    "maxLength": 120,
    "inputType": "text"
  },
  {
    "key": "type",
    "name": "component:0:type",
    "id": "component:0:type",
    "label": "Type",
    "questionText": "Type",
    "fieldType": "select dropdown",
    "required": true,
    "options": [
      {
        "value": "",
        "label": "Choose…",
        "disabled": true
      },
      {
        "value": "Algorithm",
        "label": "Algorithm",
        "title": "Defines a set of instructions",
        "group": "Standard types"
      },
      {
        "value": "ApplicationPlatform",
        "label": "Application Platform",
        "title": "Resource on which an application runs.",
        "group": "Standard types"
      },
      {
        "value": "ApplicationSpecificIntegratedCircuit",
        "label": "Application Specific Integrated Circuit",
        "title": "An integrated circuit chip customized for a particular use.",
        "group": "Standard types"
      },
      {
        "value": "BayesianNetwork",
        "label": "Bayesian Network",
        "title": "Probabilistic model that uses Bayesian inference for probability computations using a directed acyclic graph.",
        "group": "Standard types"
      },
      {
        "value": "ConvolutionalNeuralNetwork",
        "label": "Convolutional Neural Network",
        "title": "Feed forward neural network using convolution in at least one of its layers.",
        "group": "Standard types"
      },
      {
        "value": "DecisionTree",
        "label": "Decision Tree",
        "title": "Model for which inference is encoded as paths from the root to a leaf node in a tree structure.",
        "group": "Standard types"
      },
      {
        "value": "FeedForwardNeuralNetwork",
        "label": "Feed Forward Neural Network",
        "title": "Neural network where information is fed from the input layer to the output layer in one direction only.",
        "group": "Standard types"
      },
      {
        "value": "GeneticAlgorithm",
        "label": "Genetic Algorithm",
        "title": "Algorithm which simulates natural selection by creating and evolving a population of individuals (solutions) for optimization problems",
        "group": "Standard types"
      },
      {
        "value": "Hardware",
        "label": "Hardware",
        "title": "Physical equipment/components",
        "group": "Standard types"
      },
      {
        "value": "Library",
        "label": "Library",
        "title": "A collection of pre-written code",
        "group": "Standard types"
      },
      {
        "value": "LongShortTermMemory",
        "label": "Long ShortTerm Memory",
        "title": "type of recurrent neural network that processes sequential data with a satisfactory performance for both long and short span dependencies.",
        "group": "Standard types"
      },
      {
        "value": "MachineLearningAlgorithm",
        "label": "Machine Learning Algorithm",
        "title": "An algorithm to determine parameters of a machine learning model from data according to given criteria.",
        "group": "Standard types"
      },
      {
        "value": "MachineLearningLibrary",
        "label": "Machine Learning Library",
        "title": "Refers to liberaries for machine learning",
        "group": "Standard types"
      },
      {
        "value": "MachineLearningModel",
        "label": "Machine Learning Model",
        "title": "Mathematical construct that generates an inference or prediction based on input data or information.",
        "group": "Standard types"
      },
      {
        "value": "MachineLearningPlatform",
        "label": "Machine Learning Platform",
        "title": "Resource on which a ML model runs.",
        "group": "Standard types"
      },
      {
        "value": "Model",
        "label": "Model",
        "title": "physical, mathematical or otherwise logical representation of a system, entity, phenomenon, process or data.",
        "group": "Standard types"
      },
      {
        "value": "NeuralNetwork",
        "label": "Neural Network",
        "title": "Network of one or more layers of neurons connected by weighted links with adjustable weights, which takes input data and produces an output.",
        "group": "Standard types"
      },
      {
        "value": "RecurrentNeuralNetwork",
        "label": "Recurrent Neural Network",
        "title": "neural network in which outputs from both the previous layer and the previous processing step are fed into the current layer.",
        "group": "Standard types"
      },
      {
        "value": "SupportVectorMachine",
        "label": "Support Vector Machine",
        "title": "a machine learning algorithm that finds decision boundaries with maximal margins.",
        "group": "Standard types"
      },
      {
        "value": "TensorProcessingUnit",
        "label": "Tensor Processing Unit",
        "title": "An AI application-specific integrated circuit developed by Google.",
        "group": "Standard types"
      },
      {
        "value": "Tool",
        "label": "Tool",
        "title": "Refers to a software tool",
        "group": "Standard types"
      },
      {
        "value": "TrainedModel",
        "label": "Trained Model",
        "title": "Model resulted from model training.",
        "group": "Standard types"
      },
      {
        "value": "llm",
        "label": "LLM or foundation model",
        "group": "Other types"
      },
      {
        "value": "rule_engine",
        "label": "Rule engine",
        "group": "Other types"
      },
      {
        "value": "training_data",
        "label": "Training data",
        "group": "Other types"
      },
      {
        "value": "validation_data",
        "label": "Validation data",
        "group": "Other types"
      },
      {
        "value": "other_data",
        "label": "Other data (e.g. a retrieval corpus)",
        "group": "Other types"
      },
      {
        "value": "pipeline",
        "label": "Data pipeline",
        "group": "Other types"
      },
      {
        "value": "interface",
        "label": "Interface or service",
        "group": "Other types"
      },
      {
        "value": "other",
        "label": "Other",
        "group": "Other types"
      }
    ]
  },
  {
    "key": "role",
    "name": "component:0:role",
    "id": "component:0:role",
    "label": "What it does in the system",
    "questionText": "What it does in the system",
    "optional": "optional",
    "fieldType": "textarea",
    "required": false,
    "rows": 2
  },
  {
    "key": "provider",
    "name": "component:0:provider",
    "id": "component:0:provider",
    "label": "Who provides it",
    "questionText": "Who provides it",
    "fieldType": "select dropdown",
    "required": false,
    "options": [
      {
        "value": "in_house",
        "label": "In-house"
      },
      {
        "value": "third_party",
        "label": "Third party"
      }
    ]
  },
  {
    "key": "providerName",
    "name": "component:0:providerName",
    "label": "Third party",
    "questionText": "Third party",
    "fieldType": "text input",
    "required": true,
    "placeholder": "the third party, e.g. OpenAI",
    "ariaLabel": "Third party",
    "containerLabel": "Who provides it",
    "inputType": "text"
  }
];

export const ANNEX_IV_RISK_FIELDS: FormFieldSpec[] = [
  {
    "key": "risk",
    "name": "risk:0:risk",
    "id": "risk:0:risk",
    "label": "What could go wrong",
    "questionText": "What could go wrong",
    "citation": "Art 9(2)(a); Art 3(2)",
    "fieldType": "textarea",
    "required": true,
    "placeholder": "e.g. an out-of-stock alert is raised for a full shelf",
    "rows": 2
  },
  {
    "key": "source",
    "name": "risk:0:source",
    "id": "risk:0:source",
    "label": "What causes it",
    "questionText": "What causes it",
    "citation": "Art 9(2)(a)-(b)",
    "fieldType": "textarea",
    "required": true,
    "placeholder": "e.g. poor lighting, occlusion, a moved camera",
    "rows": 2
  },
  {
    "key": "sourceTerm",
    "name": "risk:0:sourceTerm",
    "id": "risk:0:sourceTerm",
    "label": "What causes it: term",
    "questionText": "What causes it: term",
    "fieldType": "select dropdown",
    "required": true,
    "ariaLabel": "What causes it: term",
    "containerLabel": "What causes it",
    "options": [
      {
        "value": "",
        "label": "Choose the matching term…"
      },
      {
        "value": "AdversarialAttack",
        "label": "Adversarial Attack",
        "title": "Inputs designed to cause the model to make a mistake"
      },
      {
        "value": "Attack",
        "label": "Attack",
        "title": "Malicious attempts to exploit vulnerabilities"
      },
      {
        "value": "BiasedTestData",
        "label": "Biased Test Data",
        "title": "Bias in test data"
      },
      {
        "value": "BiasedTrainingData",
        "label": "Biased Training Data",
        "title": "Bias in training data"
      },
      {
        "value": "BiasedValidationData",
        "label": "Biased Validation Data",
        "title": "Bias in validation data"
      },
      {
        "value": "DataPoisoning",
        "label": "Data Poisoning",
        "title": "Attack trying to manipulate the training dataset."
      },
      {
        "value": "DataRiskSource",
        "label": "Data Risk Source",
        "title": "Risk sources related to data"
      },
      {
        "value": "ErroneousInputData",
        "label": "Erroneous Input Data",
        "title": "Error in data used as input"
      },
      {
        "value": "ErroneousTestData",
        "label": "Erroneous Test Data",
        "title": "Error in test data"
      },
      {
        "value": "ErroneousTrainingData",
        "label": "Erroneous Training Data",
        "title": "Error in training data"
      },
      {
        "value": "ErroneousValidationData",
        "label": "Erroneous Validation Data",
        "title": "Error in validation data"
      },
      {
        "value": "ErrorInDataCollection",
        "label": "Error In Data Collection",
        "title": "Refers to errors in data collection process"
      },
      {
        "value": "ErrorInDataPrepration",
        "label": "Error In Data Prepration",
        "title": "Refers to errors in data prepration process"
      },
      {
        "value": "InaccurateDecision",
        "label": "Inaccurate Decision",
        "title": "Inaccurate decision generated by the system."
      },
      {
        "value": "InaccuratePrediction",
        "label": "Inaccurate Prediction",
        "title": "Inaccurate prediction generated by the system."
      },
      {
        "value": "InaccurateRecommendation",
        "label": "Inaccurate Recommendation",
        "title": "Inaccurate recommendation generated by the system."
      },
      {
        "value": "IncompleteTestData",
        "label": "Incomplete Test Data",
        "title": "Incompleteness of testing data set"
      },
      {
        "value": "IncompleteTrainingData",
        "label": "Incomplete Training Data",
        "title": "Incompleteness of training data set"
      },
      {
        "value": "IncompleteValidationData",
        "label": "Incomplete Validation Data",
        "title": "Incompleteness of validation data set"
      },
      {
        "value": "InputDataRiskSource",
        "label": "Input Data Risk Source",
        "title": "Risk sources related to input data"
      },
      {
        "value": "InsufficientHumanOversightMeasure",
        "label": "Insufficient Human Oversight Measure",
        "title": "Lack of appropriate human oversight measures"
      },
      {
        "value": "InsufficientInstruction",
        "label": "Insufficient Instruction",
        "title": "Lack of appropriate instruction for use"
      },
      {
        "value": "IrrelevantTestData",
        "label": "Irrelevant Test Data",
        "title": "Use of irrelevant data for testing"
      },
      {
        "value": "IrrelevantTrainingData",
        "label": "Irrelevant Training Data",
        "title": "Use of irrelevant data for training"
      },
      {
        "value": "IrrelevantValidationData",
        "label": "Irrelevant Validation Data",
        "title": "Use of irrelevant data for validation"
      },
      {
        "value": "LackOfTransparency",
        "label": "Lack Of Transparency",
        "title": "Refers to lack transparency regarding AI, its development, deployement, or use"
      },
      {
        "value": "LowAccuracy",
        "label": "Low Accuracy",
        "title": "Inacurracy of the predictions, recommondations, or decisions produced by the system."
      },
      {
        "value": "LowRobustness",
        "label": "Low Robustness",
        "title": "Lack of appropriate level of robustness"
      },
      {
        "value": "LowSecurity",
        "label": "Low Security",
        "title": "Lack of appropriate level of security."
      },
      {
        "value": "ModelEvasion",
        "label": "Model Evasion",
        "title": "An input, which seems normal for a human but is wrongly classified by ML models."
      },
      {
        "value": "ModelInversion",
        "label": "Model Inversion",
        "title": "A type of attack to AI models, in which the access to a model is abused to infer information about the training data."
      },
      {
        "value": "ModelRiskSource",
        "label": "Model Risk Source",
        "title": "Risk sources related to the AI model"
      },
      {
        "value": "OrganisationalRiskSource",
        "label": "Organisational Risk Source",
        "title": "Risk sources related with the organisation developing, deploying, or using AI."
      },
      {
        "value": "PerfomanceRiskSource",
        "label": "Perfomance Risk Source",
        "title": "Risk sources related to performance"
      },
      {
        "value": "StaffIncompetence",
        "label": "Staff Incompetence",
        "title": "Incompetence of staff such as human oversight actors"
      },
      {
        "value": "SystemRiskSource",
        "label": "System Risk Source",
        "title": "Risk sources related to the AI system"
      },
      {
        "value": "TestDataRiskSource",
        "label": "Test Data Risk Source",
        "title": "Risk sources related to test data"
      },
      {
        "value": "TrainingDataRiskSource",
        "label": "Training Data Risk Source",
        "title": "Risk sources related to training data"
      },
      {
        "value": "UnavailabilityOfData",
        "label": "Unavailability Of Data",
        "title": "Use of datasets that are not available"
      },
      {
        "value": "UnrepresentativeTestData",
        "label": "Unrepresentative Test Data",
        "title": "Use of unrepresentative data for testing"
      },
      {
        "value": "UnrepresentativeTrainingData",
        "label": "Unrepresentative Training Data",
        "title": "Use of unrepresentative data for training"
      },
      {
        "value": "UnrepresentativeValidationData",
        "label": "Unrepresentative Validation Data",
        "title": "Use of unrepresentative data for validation"
      },
      {
        "value": "ValidationDataRiskSource",
        "label": "Validation Data Risk Source",
        "title": "Risk sources related to validation data"
      },
      {
        "value": "WrongDataDesignChoice",
        "label": "Wrong Data Design Choice",
        "title": "Refers to the wrong choice made in the selecting datasets."
      }
    ]
  },
  {
    "key": "vulnerability",
    "name": "risk:0:vulnerability",
    "id": "risk:0:vulnerability",
    "label": "Which weakness in the system makes it possible",
    "questionText": "Which weakness in the system makes it possible",
    "citation": "Art 15(5)",
    "optional": "where applicable",
    "fieldType": "textarea",
    "required": false,
    "placeholder": "e.g. the model was not trained on low-light images",
    "rows": 2
  },
  {
    "key": "consequence",
    "name": "risk:0:consequence",
    "id": "risk:0:consequence",
    "label": "What happens as a result",
    "questionText": "What happens as a result",
    "citation": "Art 9(2)(a); Art 15(1)",
    "fieldType": "textarea",
    "required": true,
    "placeholder": "e.g. staff are sent to check a shelf that is fine",
    "rows": 2
  },
  {
    "key": "consequenceTerm",
    "name": "risk:0:consequenceTerm",
    "id": "risk:0:consequenceTerm",
    "label": "What happens as a result: term",
    "questionText": "What happens as a result: term",
    "fieldType": "select dropdown",
    "required": false,
    "ariaLabel": "What happens as a result: term",
    "containerLabel": "What happens as a result",
    "options": [
      {
        "value": "",
        "label": "Matching term (none fits)"
      },
      {
        "value": "Bias",
        "label": "Bias",
        "title": "Systematic difference in treatment of certain objects, people or groups in comparison to others."
      },
      {
        "value": "DecreasedRobustness",
        "label": "Decreased Robustness",
        "title": "Decreased level of system's robustness resulted from materialisation of a risk."
      },
      {
        "value": "DecreasedSecurity",
        "label": "Decreased Security",
        "title": "Decreased level of security of system resulted from materialisation of a risk."
      },
      {
        "value": "DegradedAccuracy",
        "label": "Degraded Accuracy",
        "title": "Decreased level of system's accuracy resulted from materialisation of a risk."
      },
      {
        "value": "ExploitationOfVulnerability",
        "label": "Exploitation Of Vulnerability",
        "title": "Exploitation of individual vulnerabilities."
      },
      {
        "value": "ImpairedDecisionMaking",
        "label": "Impaired Decision Making",
        "title": "Impairing the ability to make an informed decision."
      },
      {
        "value": "MaterialDistortionOfBehaviour",
        "label": "Material Distortion Of Behaviour",
        "title": "Materially distorting the behaviour of a person or a group of persons."
      }
    ]
  },
  {
    "key": "impactTerm",
    "name": "risk:0:impactTerm",
    "id": "risk:0:impactTerm",
    "label": "Kind of harm",
    "questionText": "Kind of harm",
    "citation": "Art 9(2)(a)",
    "fieldType": "select dropdown",
    "required": true,
    "ariaLabel": "Kind of harm: term",
    "options": [
      {
        "value": "",
        "label": "Choose the matching term…"
      },
      {
        "value": "DetrimentalTreatment",
        "label": "Detrimental Treatment",
        "title": "Detrimental treatment of persons."
      },
      {
        "value": "DiscriminatoryTreatment",
        "label": "Discriminatory Treatment",
        "title": "Discriminatory and unfair outcomes for certain individuals and groups."
      },
      {
        "value": "DistortionInHumanBehaviour",
        "label": "Distortion In Human Behaviour",
        "title": "Represent distortion of human behaviour caused by AI"
      },
      {
        "value": "Harm",
        "label": "Harm",
        "title": "Harmful impacts associated with an AI system. The types of harms include physical, psychological, financial, and economic harms that may be compound with broader societal harms in certain cases."
      },
      {
        "value": "Overreliance",
        "label": "Overreliance",
        "title": "Tendency of automatically relying or over-relying on the output produced by an AI system"
      },
      {
        "value": "PhysicalInjury",
        "label": "Physical Injury",
        "title": "Represent physical injuries caused by AI"
      },
      {
        "value": "PsychologicalHarm",
        "label": "Psychological Harm",
        "title": "Represents negative impacts of AI on psychological health"
      },
      {
        "value": "UnfavourableTreatment",
        "label": "Unfavourable Treatment",
        "title": "Unfavourable treatment of persons."
      },
      {
        "value": "WellbeingImpact",
        "label": "Wellbeing Impact",
        "title": "Refers to impacts that affect wellbeing"
      }
    ]
  },
  {
    "key": "affected",
    "name": "risk:0:affected",
    "id": "risk:0:affected",
    "label": "Who is affected",
    "questionText": "Who is affected",
    "citation": "Annex IV 2(b); Art 9(9)",
    "fieldType": "select dropdown",
    "required": true,
    "options": [
      {
        "value": "",
        "label": "Choose…",
        "disabled": true
      },
      {
        "value": "AsylumSeeker",
        "label": "Asylum Seeker",
        "title": "A person who has applied for asylum",
        "group": "Standard groups"
      },
      {
        "value": "CourseAttendee",
        "label": "Course Attendee",
        "title": "A person who attends a course.",
        "group": "Standard groups"
      },
      {
        "value": "Employee",
        "label": "Employee",
        "title": "A person in work-related contractual relationships",
        "group": "Standard groups"
      },
      {
        "value": "Family",
        "label": "Family",
        "title": "A group of people related to each other by blood or marraige",
        "group": "Standard groups"
      },
      {
        "value": "Group",
        "label": "Group",
        "title": "A group of persons such as citizens, marginsalised groups, etc.",
        "group": "Standard groups"
      },
      {
        "value": "IndividualEnteredState",
        "label": "Individual Entered State",
        "title": "A person who has entered into the territory of a State",
        "group": "Standard groups"
      },
      {
        "value": "IndividualIntendsToEnterState",
        "label": "Individual Intends To Enter State",
        "title": "A person who intends to enter into the territory of a State",
        "group": "Standard groups"
      },
      {
        "value": "JobApplicant",
        "label": "Job Applicant",
        "title": "A person who has made an application for employment",
        "group": "Standard groups"
      },
      {
        "value": "JobCandidate",
        "label": "Job Candidate",
        "title": "A person who is considered for employment.",
        "group": "Standard groups"
      },
      {
        "value": "NaturalPerson",
        "label": "Natural Person",
        "title": "An individual human being",
        "group": "Standard groups"
      },
      {
        "value": "PotentialJobApplicant",
        "label": "Potential Job Applicant",
        "title": "A person who may have applied for employment.",
        "group": "Standard groups"
      },
      {
        "value": "PotentialPublicServicesApplicant",
        "label": "Potential Public Services Applicant",
        "title": "A person who may have applied for public services.",
        "group": "Standard groups"
      },
      {
        "value": "PublicServicesApplicant",
        "label": "Public Services Applicant",
        "title": "A person who has applied for public services and benefits",
        "group": "Standard groups"
      },
      {
        "value": "PublicServicesRecipient",
        "label": "Public Services Recipient",
        "title": "Person who is recipient of public services and benefits",
        "group": "Standard groups"
      },
      {
        "value": "ResidencePermitApplicant",
        "label": "Residence Permit Applicant",
        "title": "A person who has applied for a residence permit",
        "group": "Standard groups"
      },
      {
        "value": "Student",
        "label": "Student",
        "title": "Refers to students at all levels",
        "group": "Standard groups"
      },
      {
        "value": "VisaApplicant",
        "label": "Visa Applicant",
        "title": "A person who has applied for a visa",
        "group": "Standard groups"
      },
      {
        "value": "VulnerableGroup",
        "label": "Vulnerable Group",
        "title": "A group of persons that is in a vulnerable state due to their age, disability or a specific social or economic situation.",
        "group": "Standard groups"
      },
      {
        "value": "VulnerablePerson",
        "label": "Vulnerable Person",
        "title": "An individual human being who is in a vulnerable state due to their age, disability or a specific social or economic situation.",
        "group": "Standard groups"
      },
      {
        "value": "operator",
        "label": "Operator (the company providing or running the system)",
        "group": "Other groups"
      },
      {
        "value": "user",
        "label": "User (people who use the system or are affected by it)",
        "group": "Other groups"
      }
    ]
  },
  {
    "key": "area",
    "name": "risk:0:area",
    "id": "risk:0:area",
    "label": "What is affected",
    "questionText": "What is affected",
    "citation": "Art 9(2)(a)",
    "fieldType": "multiselect",
    "required": false,
    "widget": "toggle chips",
    "taxonomyKey": "AreaOfImpact",
    "options": [
      {
        "value": "Freedom",
        "label": "Freedom",
        "title": "Refers to freedoms given to individuals"
      },
      {
        "value": "Health",
        "label": "Health",
        "title": "Refers to an individuals' health."
      },
      {
        "value": "PhysicalHealth",
        "label": "Physical Health",
        "title": "Refers to physical health."
      },
      {
        "value": "PsychologicalHealth",
        "label": "Psychological Health",
        "title": "Refers to psychological health."
      },
      {
        "value": "Right",
        "label": "Right",
        "title": "Refers to fundamental rights."
      },
      {
        "value": "RightToNondiscrimination",
        "label": "Right To Non-discrimination",
        "title": "Refers to the fundamental right to non-discrimination"
      },
      {
        "value": "Safety",
        "label": "Safety",
        "title": "Refers to the state of safety."
      }
    ]
  }
];

export const ANNEX_IV_QUESTION_FIELDS: FormFieldSpec[] = [
  {
    "key": "q:annex-1:1a",
    "name": "q:annex-1:1a",
    "id": "q:annex-1:1a",
    "label": "If this version replaces an earlier one, describe what changed and why. If it is the first release, state that.",
    "questionText": "If this version replaces an earlier one, describe what changed and why. If it is the first release, state that.",
    "citation": "Annex IV(1)(a)",
    "fieldType": "textarea",
    "required": true,
    "rows": 3,
    "section": "general-description",
    "annexPoint": "1a"
  },
  {
    "key": "q:annex-1:1b",
    "name": "q:annex-1:1b",
    "id": "q:annex-1:1b",
    "label": "Does the system work together with hardware or software that is not part of it, such as cameras, third-party software, or another AI system? If so, describe how they connect.",
    "questionText": "Does the system work together with hardware or software that is not part of it, such as cameras, third-party software, or another AI system? If so, describe how they connect.",
    "citation": "Annex IV(1)(b)",
    "optional": "where applicable",
    "fieldType": "textarea",
    "required": false,
    "rows": 3,
    "section": "general-description",
    "annexPoint": "1b"
  },
  {
    "key": "q:annex-1:1c",
    "name": "q:annex-1:1c",
    "id": "q:annex-1:1c",
    "label": "Which versions of software or firmware does the system require in order to run, and what are your requirements for updates?",
    "questionText": "Which versions of software or firmware does the system require in order to run, and what are your requirements for updates?",
    "citation": "Annex IV(1)(c)",
    "fieldType": "textarea",
    "required": true,
    "rows": 3,
    "section": "general-description",
    "annexPoint": "1c"
  },
  {
    "key": "q:annex-1:1de",
    "name": "q:annex-1:1de",
    "id": "q:annex-1:1de",
    "label": "How is the system supplied to customers: built into a device, as a download, as an online service, or in some other form? And what computer or hardware does it need to run on?",
    "questionText": "How is the system supplied to customers: built into a device, as a download, as an online service, or in some other form? And what computer or hardware does it need to run on?",
    "citation": "Annex IV(1)(d)-(e)",
    "fieldType": "textarea",
    "required": true,
    "rows": 3,
    "section": "general-description",
    "annexPoint": "1de"
  },
  {
    "key": "q:annex-1:1f",
    "name": "q:annex-1:1f",
    "id": "q:annex-1:1f",
    "label": "Is the system built into a physical product? If so, describe what that product looks like from the outside, any labels or markings on it, and how the parts are arranged inside. Indicate where the photographs or drawings are held.",
    "questionText": "Is the system built into a physical product? If so, describe what that product looks like from the outside, any labels or markings on it, and how the parts are arranged inside. Indicate where the photographs or drawings are held.",
    "citation": "Annex IV(1)(f)",
    "optional": "where applicable",
    "fieldType": "textarea",
    "required": false,
    "rows": 3,
    "section": "general-description",
    "annexPoint": "1f"
  },
  {
    "key": "q:annex-1:1gh",
    "name": "q:annex-1:1gh",
    "id": "q:annex-1:1gh",
    "label": "What does the system look like to the companies that use it, and what instructions do you provide to them?",
    "questionText": "What does the system look like to the companies that use it, and what instructions do you provide to them?",
    "citation": "Annex IV(1)(g)-(h)",
    "fieldType": "textarea",
    "required": true,
    "rows": 3,
    "section": "general-description",
    "annexPoint": "1gh"
  },
  {
    "key": "q:annex-2:2a",
    "name": "q:annex-2:2a",
    "id": "q:annex-2:2a",
    "label": "How was the system built, step by step? Include any pre-trained models or third-party tools you started from, and describe how you used, connected or modified them.",
    "questionText": "How was the system built, step by step? Include any pre-trained models or third-party tools you started from, and describe how you used, connected or modified them.",
    "citation": "Annex IV(2)(a)",
    "fieldType": "textarea",
    "required": true,
    "rows": 3,
    "section": "development-and-design",
    "annexPoint": "2a"
  },
  {
    "key": "q:annex-2:2b",
    "name": "q:annex-2:2b",
    "id": "q:annex-2:2b",
    "label": "How does the system work, and why was it built that way? Cover what it does internally to reach a result; the main choices you made and the assumptions behind them, including who the system is intended to be used on; what the system is trying to get right, and which inputs matter most to it; what its output looks like and how good that output is expected to be; and anything you had to trade off to make the system safer, fairer, more accurate, or easier for a person to oversee.",
    "questionText": "How does the system work, and why was it built that way? Cover what it does internally to reach a result; the main choices you made and the assumptions behind them, including who the system is intended to be used on; what the system is trying to get right, and which inputs matter most to it; what its output looks like and how good that output is expected to be; and anything you had to trade off to make the system safer, fairer, more accurate, or easier for a person to oversee.",
    "citation": "Annex IV(2)(b)",
    "fieldType": "textarea",
    "required": true,
    "rows": 5,
    "section": "development-and-design",
    "annexPoint": "2b"
  },
  {
    "key": "q:annex-2:2c",
    "name": "q:annex-2:2c",
    "id": "q:annex-2:2c",
    "label": "How do the parts of the system fit together and pass work to each other, and how much computing power did you use to build, train and test it?",
    "questionText": "How do the parts of the system fit together and pass work to each other, and how much computing power did you use to build, train and test it?",
    "citation": "Annex IV(2)(c)",
    "fieldType": "textarea",
    "required": true,
    "rows": 3,
    "section": "development-and-design",
    "annexPoint": "2c"
  },
  {
    "key": "q:annex-2:2d",
    "name": "q:annex-2:2d",
    "id": "q:annex-2:2d",
    "label": "What data was the system trained on? Describe where it came from, how much of it there is, what it covers, how it was selected, how it was labelled, and how it was cleaned.",
    "questionText": "What data was the system trained on? Describe where it came from, how much of it there is, what it covers, how it was selected, how it was labelled, and how it was cleaned.",
    "citation": "Annex IV(2)(d)",
    "optional": "where applicable",
    "fieldType": "textarea",
    "required": false,
    "rows": 3,
    "section": "development-and-design",
    "annexPoint": "2d"
  },
  {
    "key": "q:annex-2:2e",
    "name": "q:annex-2:2e",
    "id": "q:annex-2:2e",
    "label": "How can a person monitor the system, intervene, or stop it? And what does the system show the people using it so they can understand its results and judge how much to rely on them?",
    "questionText": "How can a person monitor the system, intervene, or stop it? And what does the system show the people using it so they can understand its results and judge how much to rely on them?",
    "citation": "Annex IV(2)(e)",
    "fieldType": "textarea",
    "required": true,
    "rows": 3,
    "section": "development-and-design",
    "annexPoint": "2e"
  },
  {
    "key": "q:annex-2:2f",
    "name": "q:annex-2:2f",
    "id": "q:annex-2:2f",
    "label": "Are there changes to the system or to its performance that you already plan to make, such as retraining on a regular schedule? If so, describe them and how you will keep the system safe and accurate as they happen.",
    "questionText": "Are there changes to the system or to its performance that you already plan to make, such as retraining on a regular schedule? If so, describe them and how you will keep the system safe and accurate as they happen.",
    "citation": "Annex IV(2)(f)",
    "optional": "where applicable",
    "fieldType": "textarea",
    "required": false,
    "rows": 3,
    "section": "development-and-design",
    "annexPoint": "2f"
  },
  {
    "key": "q:annex-2:2g",
    "name": "q:annex-2:2g",
    "id": "q:annex-2:2g",
    "label": "How was the system tested, and what were the results? Describe the data you tested it on, how you measure whether it is accurate and whether it holds up in difficult conditions, whether you checked that it performs equally well for different groups of people, and where the dated and signed test records are held.",
    "questionText": "How was the system tested, and what were the results? Describe the data you tested it on, how you measure whether it is accurate and whether it holds up in difficult conditions, whether you checked that it performs equally well for different groups of people, and where the dated and signed test records are held.",
    "citation": "Annex IV(2)(g)",
    "fieldType": "textarea",
    "required": true,
    "rows": 5,
    "section": "development-and-design",
    "annexPoint": "2g"
  },
  {
    "key": "q:annex-2:2h",
    "name": "q:annex-2:2h",
    "id": "q:annex-2:2h",
    "label": "What measures are in place to keep the system secure against tampering, misuse and attack?",
    "questionText": "What measures are in place to keep the system secure against tampering, misuse and attack?",
    "citation": "Annex IV(2)(h)",
    "fieldType": "textarea",
    "required": true,
    "rows": 3,
    "section": "development-and-design",
    "annexPoint": "2h"
  }
];

export const ANNEX_IV_PANELS: Record<string, { heading?: string | null; help?: string | null; hint?: string | null; citation?: string | null }> = {
  "start-from-a-document": {
    "heading": "Start from a document",
    "help": null,
    "hint": "If the system is already written up somewhere, upload it and the answers below are filled in from it. You can change any of them before saving. PDF, Word, text or markdown.",
    "citation": null
  },
  "identification": {
    "heading": "Identification",
    "help": "Tell us what AI system this qualification is for. The tag on each field shows which part of the EU AI Act asks for it.",
    "hint": null,
    "citation": null
  },
  "general-description": {
    "heading": "General description",
    "help": "Answer in your own words: plain descriptions are more useful here than formal language. Everything is required except the questions marked where applicable, which you can leave blank when they do not apply to your system. The tag on each question shows which part of EU AI Act Annex IV it covers, for whoever reviews your answers later.",
    "hint": null,
    "citation": null
  },
  "development-and-design": {
    "heading": "Development and design",
    "help": "Answer in your own words: plain descriptions are more useful here than formal language. Everything is required except the questions marked where applicable, which you can leave blank when they do not apply to your system. The tag on each question shows which part of EU AI Act Annex IV it covers, for whoever reviews your answers later.",
    "hint": null,
    "citation": null
  },
  "system-components": {
    "heading": "System components",
    "help": "One row per part of the system: its models, rule engines, LLMs, the data it is trained or validated on, its pipelines and interfaces. Each part can then be the target of an assessment. A test set is not a component: it is what an assessment uses.",
    "hint": null,
    "citation": "Annex IV(2)(b), (2)(c)"
  },
  "risk-identification": {
    "heading": "Risk identification",
    "help": "One row per risk. Say what could go wrong, why, what follows, and who and what it affects.",
    "hint": null,
    "citation": "Art 9(2); Annex IV 5"
  }
};

export const ANNEX_IV_SECTION_META: Record<string, { label: string; help?: string | null }> = {
  "identification-and-use": {
    "label": "Identification and use",
    "help": "Tell us what AI system this qualification is for. The tag on each field shows which part of the EU AI Act asks for it."
  },
  "general-description": {
    "label": "General description",
    "help": "Answer in your own words: plain descriptions are more useful here than formal language. Everything is required except the questions marked where applicable, which you can leave blank when they do not apply to your system. The tag on each question shows which part of EU AI Act Annex IV it covers, for whoever reviews your answers later."
  },
  "development-and-design": {
    "label": "Development and design",
    "help": "Answer in your own words: plain descriptions are more useful here than formal language. Everything is required except the questions marked where applicable, which you can leave blank when they do not apply to your system. The tag on each question shows which part of EU AI Act Annex IV it covers, for whoever reviews your answers later."
  },
  "system-components": {
    "label": "System components",
    "help": "One row per part of the system: its models, rule engines, LLMs, the data it is trained or validated on, its pipelines and interfaces. Each part can then be the target of an assessment. A test set is not a component: it is what an assessment uses."
  },
  "risk-identification": {
    "label": "Risk identification",
    "help": "One row per risk. Say what could go wrong, why, what follows, and who and what it affects."
  }
};

export const ANNEX_IV_SAVE_CHOICE: { legend: string; options: { value: string; label: string }[] } = {
  "legend": "What does this save do?",
  "options": [
    {
      "value": "system",
      "label": "The system changed (new version)"
    },
    {
      "value": "correction",
      "label": "Correcting the description of Version 1 (saved as Version 1, revision 2)"
    }
  ]
};

