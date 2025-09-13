import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { useReactToPrint } from 'react-to-print';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import IndividualReport from '../Components/IndividualReport';
import ClassMarklist from '../Components/ClassMarklist';
import ExamNavigation from '../Components/ExamNavigation';
import { fetchResults } from '../api/results';
import '../Components/examModuleStyles.css';

const Reports = () => {
  const [allStudents, setAllStudents] = useState([]);
  const [selectedClass, setSelectedClass] = useState('All Classes');
  const [selectedExamType, setSelectedExamType] = useState('All Exams');
  const [marklistClass, setMarklistClass] = useState('All Classes');
  const [loading, setLoading] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [studentSearchTerm, setStudentSearchTerm] = useState("");
  // Set print orientation based on class (landscape for Grade 5-9)
  const [printOrientation, setPrintOrientation] = useState('portrait');

  // Automatically set orientation based on selected class for marklists
  useEffect(() => {
    if (marklistClass && marklistClass !== 'All Classes') {
      const gradesRequiringLandscape = ['Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9'];
      if (gradesRequiringLandscape.includes(marklistClass)) {
        setPrintOrientation('landscape');
      } else {
        setPrintOrientation('portrait');
      }
    }
  }, [marklistClass]);
  const [downloadingClass, setDownloadingClass] = useState(false);
  const [downloadingIndividual, setDownloadingIndividual] = useState(false);

  const individualRef = useRef();
  const classRef = useRef();

  // Fetch all results on component mount
  useEffect(() => {
    const loadResults = async () => {
      try {
        setLoading(true);
        const results = await fetchResults();
        // Ensure results is always an array
        setAllStudents(Array.isArray(results) ? results : []);
      } catch (error) {
        console.error('Error fetching results:', error);
        setAllStudents([]); // Set empty array on error
      } finally {
        setLoading(false);
      }
    };
    loadResults();
  }, []);

  // Filter students based on selected class and exam type for individual reports
  const filteredStudents = useMemo(() => {
    // Ensure allStudents is an array before filtering
    let filtered = Array.isArray(allStudents) ? allStudents : [];

    if (selectedClass !== 'All Classes') {
      filtered = filtered.filter(student => student.class === selectedClass);
    }

    if (selectedExamType !== 'All Exams') {
      filtered = filtered.filter(student => student.examType === selectedExamType);
    }

    // Add ranking/position to filtered students
    const studentsWithMean = filtered.filter(s => typeof s.mean === 'number' && !isNaN(s.mean));
    const studentsWithoutMean = filtered.filter(s => !(typeof s.mean === 'number' && !isNaN(s.mean)));

    // Sort by mean score in descending order and add position
    studentsWithMean.sort((a, b) => b.mean - a.mean);
    studentsWithMean.forEach((student, index) => {
      student.position = index + 1;
    });

    // Students without valid means get no position
    studentsWithoutMean.forEach(student => {
      student.position = '-';
    });

    return [...studentsWithMean, ...studentsWithoutMean];
  }, [allStudents, selectedClass, selectedExamType]);

    // Filter students based on search term
    const searchFilteredStudents = useMemo(() => {
      if (!studentSearchTerm.trim()) return filteredStudents;
      return filteredStudents.filter(student => 
        student.name?.toLowerCase().includes(studentSearchTerm.toLowerCase())
      );
    }, [filteredStudents, studentSearchTerm]);

    const selectedStudent = useMemo(() =>
      filteredStudents.find(s => (s.id || s._id) === selectedStudentId),
      [filteredStudents, selectedStudentId]
    );

  // Filter students for marklist based on marklist class selection
  const marklistStudents = useMemo(() => {
    // Ensure allStudents is an array before filtering
    let filtered = Array.isArray(allStudents) ? allStudents : [];

    if (marklistClass !== 'All Classes') {
      filtered = filtered.filter(student => student.class === marklistClass);
    }

    if (selectedExamType !== 'All Exams') {
      filtered = filtered.filter(student => student.examType === selectedExamType);
    }

    // Add ranking/position to marklist students
    const studentsWithMean = filtered.filter(s => typeof s.mean === 'number' && !isNaN(s.mean));
    const studentsWithoutMean = filtered.filter(s => !(typeof s.mean === 'number' && !isNaN(s.mean)));

    // Sort by mean score in descending order and add position
    studentsWithMean.sort((a, b) => b.mean - a.mean);
    studentsWithMean.forEach((student, index) => {
      student.position = index + 1;
    });

    // Students without valid means get no position
    studentsWithoutMean.forEach(student => {
      student.position = '-';
    });

    return [...studentsWithMean, ...studentsWithoutMean];
  }, [allStudents, marklistClass, selectedExamType]);

  // Get unique classes and exam types for filters
  const availableClasses = useMemo(() => {
    const classes = [...new Set(allStudents.map(s => s.class).filter(Boolean))];
    return ['All Classes', ...classes];
  }, [allStudents]);

  const availableExamTypes = useMemo(() => {
    const examTypes = [...new Set(allStudents.map(s => s.examType).filter(Boolean))];
    return ['All Exams', ...examTypes];
  }, [allStudents]);


  // Download handlers
  const handleDownloadIndividual = useCallback(async () => {
    if (!selectedStudent || !individualRef.current) return;

    setDownloadingIndividual(true);
    try {
      // Hide buttons and navigation during capture
      const style = document.createElement('style');
      style.innerHTML = `
        .no-print { display: none !important; }
        button { display: none !important; }
        nav { display: none !important; }
        .exam-nav { display: none !important; }
      `;
      document.head.appendChild(style);

      const canvas = await html2canvas(individualRef.current, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: individualRef.current.scrollWidth,
        height: individualRef.current.scrollHeight
      });

      // Remove the temporary style
      document.head.removeChild(style);

      const imgWidth = 210; // A4 width in mm
      const pageHeight = 295; // A4 height in mm
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;

      const pdf = new jsPDF(printOrientation, 'mm', 'a4');
      let position = 0;

      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`Individual_Report_${selectedStudent.name}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Error generating PDF. Please try again.');
    } finally {
      setDownloadingIndividual(false);
    }
  }, [selectedStudent, printOrientation]);

  const handleDownloadClass = useCallback(async () => {
    if (!classRef.current || marklistStudents.length === 0) return;

    setDownloadingClass(true);
    try {
      // Enhanced print styles for complete document capture
      const style = document.createElement('style');
      style.innerHTML = `
        .no-print { display: none !important; }
        button { display: none !important; }
        nav { display: none !important; }
        .exam-nav { display: none !important; }

        /* Excel-like table styling for complete capture */
        .print-container {
          width: 100% !important;
          max-width: none !important;
          overflow: visible !important;
          height: auto !important;
          max-height: none !important;
          font-size: 10px !important;
          padding: 15px !important;
        }

        .print-container .table-wrapper {
          overflow: visible !important;
          max-height: none !important;
          height: auto !important;
          page-break-inside: auto !important;
        }

        .print-container table {
          width: 100% !important;
          border-collapse: collapse !important;
          font-size: 9px !important;
          page-break-inside: auto !important;
          overflow: visible !important;
          height: auto !important;
          table-layout: fixed !important;
        }

        .print-container th,
        .print-container td {
          padding: 4px 3px !important;
          border: 1px solid #000 !important;
          font-size: 9px !important;
          line-height: 1.2 !important;
          word-wrap: break-word !important;
          overflow: visible !important;
          white-space: nowrap !important;
          text-overflow: clip !important;
          page-break-inside: avoid !important;
        }

        .print-container th {
          background: #e6e6e6 !important;
          font-weight: bold !important;
          text-align: center !important;
        }

        .print-container tbody tr {
          page-break-inside: avoid !important;
          page-break-after: auto !important;
        }

        /* Ensure letterhead scales properly */
        .print-container img {
          max-width: 100% !important;
          height: auto !important;
          page-break-inside: avoid !important;
        }

        /* Statistics sections */
        .print-container div[style*="grid"] {
          page-break-inside: avoid !important;
        }

        /* Force all content to be visible */
        * {
          overflow: visible !important;
          max-height: none !important;
        }
      `;
      document.head.appendChild(style);

      // Wait for styles to apply
      await new Promise(resolve => setTimeout(resolve, 500));

      // Capture with optimized settings for large documents
      const canvas = await html2canvas(classRef.current, {
        scale: printOrientation === 'landscape' ? 1.5 : 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: classRef.current.scrollWidth,
        height: classRef.current.scrollHeight,
        scrollX: 0,
        scrollY: 0,
        windowWidth: classRef.current.scrollWidth,
        windowHeight: classRef.current.scrollHeight,
        ignoreElements: (element) => {
          return element.classList && (
            element.classList.contains('no-print') ||
            element.tagName === 'BUTTON' ||
            element.tagName === 'NAV'
          );
        }
      });

      // Remove the temporary style
      document.head.removeChild(style);

      const orientation = printOrientation === 'landscape' ? 'l' : 'p';
      const pdf = new jsPDF(orientation, 'mm', 'a4');

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const margin = 10; // 10mm margin
      const availableWidth = pdfWidth - (margin * 2);
      const availableHeight = pdfHeight - (margin * 2);

      // Calculate scaling to fit content properly with improved page splitting
      const imgWidth = availableWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      // Check if content fits on one page
      if (imgHeight > availableHeight) {
        // Multi-page document - split content intelligently
        const pageHeight = availableHeight;
        const totalPages = Math.ceil(imgHeight / pageHeight);

        for (let page = 0; page < totalPages; page++) {
          if (page > 0) pdf.addPage(orientation);

          // Calculate source coordinates for this page
          const sourceY = page * pageHeight * (canvas.height / imgHeight);
          const sourceHeight = Math.min(
            pageHeight * (canvas.height / imgHeight), 
            canvas.height - sourceY
          );

          // Create a canvas for each page
          const pageCanvas = document.createElement('canvas');
          const pageCtx = pageCanvas.getContext('2d');

          pageCanvas.width = canvas.width;
          pageCanvas.height = sourceHeight;

          // Draw the portion of the original canvas for this page
          pageCtx.drawImage(
            canvas,
            0, sourceY, canvas.width, sourceHeight,
            0, 0, canvas.width, sourceHeight
          );

          // Calculate dimensions for this page
          const pageImgWidth = imgWidth;
          const pageImgHeight = (sourceHeight * imgWidth) / canvas.width;

          // Add image to PDF, positioned at margin
          pdf.addImage(
            pageCanvas.toDataURL('image/png'), 
            'PNG', 
            margin, 
            margin, 
            pageImgWidth, 
            pageImgHeight
          );
        }
      } else {
        // Single page - use full available width
        pdf.addImage(
          canvas.toDataURL('image/png'), 
          'PNG', 
          margin, 
          margin, 
          imgWidth, 
          imgHeight
        );
      }

      const className = marklistClass !== 'All Classes' ? marklistClass : 'All';
      const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
      pdf.save(`Class_Marklist_${className}_${timestamp}.pdf`);

    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Error generating PDF. Please try again.');
    } finally {
      setDownloadingClass(false);
    }
  }, [marklistStudents, marklistClass, printOrientation]);


  // Memoize print handlers for performance and to avoid unnecessary re-renders
  const handlePrintIndividual = useReactToPrint({
    contentRef: individualRef,
    documentTitle: `Individual_Report_${selectedStudent?.name || 'Student'}`,
    removeAfterPrint: true,
    onBeforeGetContent: () => {
      return new Promise((resolve) => {
        // Remove any existing print styles
        const existingStyles = document.querySelectorAll('[data-print-styles]');
        existingStyles.forEach(style => style.remove());

        // Add new print styles with current orientation
        const printStyles = `
          @media print {
            body * { visibility: hidden; }
            .print-container, .print-container * { visibility: visible; }
            .print-container { 
              position: absolute; 
              top: 0; 
              left: 0; 
              width: 100% !important; 
              margin: 0 !important;
              padding: 0 !important;
              page-break-inside: avoid;
            }
            .no-print { display: none !important; }
            button { display: none !important; }
            nav { display: none !important; }
            .exam-nav { display: none !important; }
            table { 
              page-break-inside: auto !important;
              width: 100% !important;
            }
            tr { 
              page-break-inside: avoid !important;
              page-break-after: auto !important;
            }
            thead {
              display: table-header-group !important;
            }
            tbody {
              display: table-row-group !important;
            }
            @page {
              size: ${printOrientation === 'landscape' ? 'landscape' : 'portrait'};
              margin: 0.5in;
            }
          }
        `;

        const styleSheet = document.createElement('style');
        styleSheet.type = 'text/css';
        styleSheet.innerText = printStyles;
        styleSheet.setAttribute('data-print-styles', 'true');
        document.head.appendChild(styleSheet);

        setTimeout(resolve, 100);
      });
    }
  });

  const handlePrintClass = useReactToPrint({
    contentRef: classRef,
    documentTitle: `Class_Marklist_${marklistClass !== 'All Classes' ? marklistClass : 'All'}`,
    removeAfterPrint: true,
    onBeforeGetContent: () => {
      return new Promise((resolve) => {
        // Remove any existing print styles
        const existingStyles = document.querySelectorAll('[data-print-styles-marklist]');
        existingStyles.forEach(style => style.remove());

        // Add new print styles with current orientation
        const printStyles = `
          @media print {
            body * { visibility: hidden; }
            .print-container, .print-container * { visibility: visible; }
            .print-container { 
              position: absolute; 
              top: 0; 
              left: 0; 
              width: 100% !important; 
              margin: 0 !important;
              padding: 10px !important;
              overflow: visible !important;
              height: auto !important;
              max-height: none !important;
              font-size: 9px !important;
            }
            .no-print { display: none !important; }
            button { display: none !important; }
            nav { display: none !important; }
            .exam-nav { display: none !important; }

            /* Excel-like table printing - complete document capture */
            .table-wrapper, .print-table-wrapper {
              overflow: visible !important;
              max-height: none !important;
              height: auto !important;
              width: 100% !important;
              page-break-inside: auto !important;
            }
            
            table, .print-optimized-table { 
              page-break-inside: auto !important;
              width: 100% !important;
              border-collapse: collapse !important;
              font-size: 9px !important;
              border: 2px solid #000 !important;
              table-layout: fixed !important;
              overflow: visible !important;
              height: auto !important;
            }
            
            tr, .print-table-row { 
              page-break-inside: avoid !important;
              page-break-after: auto !important;
              height: auto !important;
            }
            
            th, td {
              page-break-inside: avoid !important;
              border: 1px solid #000 !important;
              padding: 4px 3px !important;
              font-size: 9px !important;
              line-height: 1.3 !important;
              word-wrap: break-word !important;
              overflow: visible !important;
              text-overflow: clip !important;
              white-space: nowrap !important;
            }
            
            th, .print-table-header th {
              background: #e6e6e6 !important;
              color: #000000 !important;
              font-weight: bold !important;
              text-align: center !important;
              -webkit-print-color-adjust: exact !important;
              color-adjust: exact !important;
              border: 2px solid #000 !important;
            }
            
            thead, .print-table-header {
              display: table-header-group !important;
            }
            
            tbody, .print-table-body {
              display: table-row-group !important;
            }
            
            tfoot {
              display: table-footer-group !important;
            }

            /* Statistics sections should stay together */
            div[style*="grid"] {
              page-break-inside: avoid !important;
            }

            /* Fix subject rankings text colors for print */
            .print-container h3,
            .print-container h4 {
              color: #000000 !important;
              -webkit-print-color-adjust: exact !important;
              color-adjust: exact !important;
            }

            /* Fix all text colors in statistics sections */
            .print-container div[style*="background"] {
              color: #000000 !important;
            }

            .print-container div[style*="color: #1e40af"] {
              color: #000000 !important;
            }

            .print-container div[style*="color: #2c3e50"] {
              color: #000000 !important;
            }

            /* Ensure all subject ranking text is black */
            .print-container div[style*="Subject Rankings"] * {
              color: #000000 !important;
            }

            /* Ensure images scale properly */
            img {
              max-width: 100% !important;
              height: auto !important;
              page-break-inside: avoid !important;
            }

            /* Force all content to be visible */
            * {
              overflow: visible !important;
              max-height: none !important;
              height: auto !important;
            }

            /* Ensure all text is black for print legibility */
            .print-container * {
              color: #000000 !important;
              -webkit-print-color-adjust: exact !important;
              color-adjust: exact !important;
            }

            /* Override specific color styles for print */
            .print-container [style*="color:"],
            .print-container [style*="color "] {
              color: #000000 !important;
            }

            @page {
              size: ${printOrientation === 'landscape' ? 'A4 landscape' : 'A4 portrait'};
              margin: 0.3in;
            }

            /* Repeat table headers on each page */
            @page :first {
              margin-top: 0.5in;
            }
          }
        `;

        const styleSheet = document.createElement('style');
        styleSheet.type = 'text/css';
        styleSheet.innerText = printStyles;
        styleSheet.setAttribute('data-print-styles-marklist', 'true');
        document.head.appendChild(styleSheet);

        setTimeout(resolve, 100);
      });
    }
  });

  const styles = {
    container: { padding: '2em', fontFamily: 'sans-serif' },
    section: { marginBottom: '2em' },
    report: { marginTop: '1em', border: '1px solid #aaa', padding: '1em', borderRadius: '8px', background: '#fff' },
    button: {
      marginTop: '1em',
      padding: '1em 1.5em',
      cursor: 'pointer',
      background: 'linear-gradient(90deg, #4f8cff 0%, #2355d6 100%)',
      color: '#fff',
      border: 'none',
      borderRadius: '8px',
      fontWeight: 500,
      fontSize: '1.05em',
      transition: 'background 0.2s, transform 0.2s',
      boxShadow: '0 2px 8px rgba(79,140,255,0.08)'
    },
    filtersContainer: {
        display: 'flex',
        flexWrap: 'wrap',
        gap: '10px',
        marginBottom: '1em'
    },
    filterGroup: {
        display: 'flex',
        flexDirection: 'column'
    },
    label: {
        marginBottom: '0.5em'
    },
    select: {
        padding: '0.5em',
        borderRadius: '5px',
        border: '1px solid #ccc'
    }
  };



  if (loading) {
    return (
      <div className="exam-module-container">
        <ExamNavigation />
        <h1>Reports and Printing</h1>
        <p>Loading student data...</p>
      </div>
    );
  }

  const modernStyles = {
    container: {
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      minHeight: '100vh',
      padding: '20px',
      fontFamily: '"Inter", "Segoe UI", Tahoma, Geneva, Verdana, sans-serif'
    },
    contentWrapper: {
      maxWidth: '1600px',
      margin: '0 auto',
      background: 'rgba(255, 255, 255, 0.95)',
      borderRadius: '24px',
      padding: '40px',
      boxShadow: '0 20px 60px rgba(0, 0, 0, 0.1)',
      backdropFilter: 'blur(10px)'
    },
    header: {
      textAlign: 'center',
      marginBottom: '40px'
    },
    title: {
      fontSize: '3rem',
      fontWeight: '700',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      marginBottom: '10px',
      letterSpacing: '-1px'
    },
    subtitle: {
      fontSize: '1.2rem',
      color: '#6b7280',
      fontWeight: '400'
    },
    filtersContainer: {
      background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
      borderRadius: '16px',
      padding: '24px',
      marginBottom: '32px',
      display: 'flex',
      gap: '24px',
      alignItems: 'center',
      flexWrap: 'wrap',
      boxShadow: '0 4px 20px rgba(0, 0, 0, 0.05)'
    },
    label: {
      fontSize: '0.9rem',
      fontWeight: '600',
      color: '#374151',
      letterSpacing: '0.5px',
      marginRight: '12px'
    },
    select: {
      padding: '12px 16px',
      borderRadius: '12px',
      border: '2px solid #e5e7eb',
      fontSize: '1rem',
      color: '#374151',
      fontWeight: '500',
      background: '#fff',
      cursor: 'pointer',
      transition: 'all 0.3s ease',
      outline: 'none',
      minWidth: '160px'
    },
    sectionHeader: {
      fontSize: '1.8rem',
      fontWeight: '700',
      color: '#1f2937',
      marginBottom: '24px',
      padding: '16px 0',
      borderBottom: '3px solid #e5e7eb'
    }
  };

  return (
    <div style={modernStyles.container}>
      <ExamNavigation />
      <div style={modernStyles.contentWrapper}>
        <div style={modernStyles.header}>
          <h1 style={modernStyles.title}>Reports and Printing</h1>
          <p style={modernStyles.subtitle}>Generate and print comprehensive student reports</p>
        </div>

        {/* Global Filter Controls */}
        <div className="no-print" style={modernStyles.filtersContainer}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <label htmlFor="examFilter" style={modernStyles.label}>
              Filter by Exam:
            </label>
            <select
              id="examFilter"
              value={selectedExamType}
              onChange={(e) => setSelectedExamType(e.target.value)}
              style={modernStyles.select}
            >
              {availableExamTypes.map(examType => (
                <option key={examType} value={examType}>
                  {examType === 'opener' ? 'Opener' : 
                   examType === 'midterm' ? 'Midterm' : 
                   examType === 'endterm' ? 'Endterm' : examType}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={styles.section}>
          <h2 style={modernStyles.sectionHeader}>📄 Individual Report</h2>

        {/* Filters */}
        <div className="no-print" style={{ display: 'flex', gap: '1em', alignItems: 'center', marginBottom: '1em', flexWrap: 'wrap' }}>
          <div>
            <label htmlFor="individualClassFilter" style={{ marginRight: '0.5em' }}>
              Filter by Class:
            </label>
            <select
              id="individualClassFilter"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              style={{ padding: '0.5em', borderRadius: '4px', border: '1px solid #ccc' }}
            >
              {availableClasses.map(className => (
                <option key={className} value={className}>
                  {className}
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginLeft: 'auto', fontWeight: 'bold' }}>
            Showing {filteredStudents.length} student{filteredStudents.length !== 1 ? 's' : ''}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1em', alignItems: 'center', marginBottom: '1em', flexWrap: 'wrap' }}>
          <div>
            <label htmlFor="studentSelect" style={{ marginRight: '0.5em' }}>
              Select Student:
            </label>
            <select
              id="studentSelect"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              style={{ padding: '0.5em', borderRadius: '4px', border: '1px solid #ccc', minWidth: '200px' }}
            >
              <option value="">Select a student...</option>
              {searchFilteredStudents.filter(Boolean).map(student => (
                <option key={student.id || student._id} value={student.id || student._id}>
                  {student.name || `Student ${student.id || student._id}`} 
                  {student.class && ` (${student.class})`}
                  {student.examType && ` - ${student.examType}`}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5em' }}>
            <label htmlFor="studentSearch" style={{ marginRight: '0.5em' }}>
              Search Students:
            </label>
            <input
              id="studentSearch"
              type="text"
              value={studentSearchTerm}
              onChange={(e) => setStudentSearchTerm(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter' && searchFilteredStudents.length > 0) {
                  setSelectedStudentId(searchFilteredStudents[0].id || searchFilteredStudents[0]._id);
                }
              }}
              placeholder="Search by name..."
              style={{ 
                padding: '0.5em', 
                borderRadius: '4px', 
                border: '1px solid #ccc',
                minWidth: '200px'
              }}
            />
            <button
              onClick={() => {
                if (searchFilteredStudents.length > 0) {
                  setSelectedStudentId(searchFilteredStudents[0].id || searchFilteredStudents[0]._id);
                }
              }}
              disabled={searchFilteredStudents.length === 0}
              style={{
                padding: '0.5em 1em',
                borderRadius: '4px',
                border: '1px solid #4f8cff',
                backgroundColor: searchFilteredStudents.length > 0 ? '#4f8cff' : '#ccc',
                color: '#fff',
                cursor: searchFilteredStudents.length > 0 ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3em'
              }}
            >
              🔍 Search
            </button>
          </div>
        </div>
        {selectedStudent && (
          <div ref={individualRef} style={styles.report} className="print-container">
            <IndividualReport student={selectedStudent} classData={filteredStudents} />
          </div>
        )}
        {/* Print Options */}
        <div className="no-print" style={{ margin: '1em 0', padding: '1.5em', backgroundColor: '#f8f9fa', borderRadius: '12px', border: '2px solid #e9ecef' }}>
          <h4 style={{ margin: '0 0 1em 0', color: '#495057', fontWeight: '600' }}>📊 Excel-Style Print Options</h4>

          <div style={{ display: 'flex', gap: '2em', alignItems: 'center', flexWrap: 'wrap' }}>
            <div>
              <label style={{ fontWeight: 'bold', marginRight: '1em', color: '#495057' }}>Page Orientation:</label>
              {marklistClass && ['Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9'].includes(marklistClass) && (
                <div style={{ 
                  marginTop: '0.5em', 
                  padding: '0.5em', 
                  backgroundColor: '#e3f2fd', 
                  borderRadius: '5px',
                  fontSize: '0.9em',
                  color: '#1565c0'
                }}>
                  <strong>📐 Auto-selected:</strong> Landscape orientation for {marklistClass} (recommended for optimal layout)
                </div>
              )}
              <div style={{ marginTop: '0.5em' }}>
                <label style={{ display: 'block', marginBottom: '0.5em' }}>
                  <input
                    type="radio"
                    value="portrait"
                    checked={printOrientation === 'portrait'}
                    onChange={(e) => setPrintOrientation(e.target.value)}
                    style={{ marginRight: '0.5em' }}
                  />
                  Portrait (Recommended for smaller classes)
                </label>
                <label style={{ display: 'block' }}>
                  <input
                    type="radio"
                    value="landscape"
                    checked={printOrientation === 'landscape'}
                    onChange={(e) => setPrintOrientation(e.target.value)}
                    style={{ marginRight: '0.5em' }}
                  />
                  Landscape (Recommended for large marklists)
                </label>
              </div>
            </div>
          </div>

          <div style={{ marginTop: '1em', padding: '0.8em', backgroundColor: '#d1ecf1', borderRadius: '8px', fontSize: '0.9em' }}>
            <strong>💡 Tip:</strong> Use Landscape orientation for classes with many subjects or students. 
            The system will automatically split large tables across multiple pages with proper headers on each page.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <button
          onClick={handlePrintIndividual}
          style={{
            ...styles.button,
            opacity: !selectedStudent ? 0.6 : 1,
            cursor: !selectedStudent ? 'not-allowed' : 'pointer'
          }}
          disabled={!selectedStudent}
        >
          Print Individual Report ({printOrientation})
        </button>
        <button
          onClick={handleDownloadIndividual}
          style={{
            ...styles.button,
            backgroundColor: '#28a745',
            opacity: downloadingIndividual ? 0.7 : 1,
            cursor: downloadingIndividual ? 'wait' : (!selectedStudent ? 'not-allowed' : 'pointer')
          }}
          disabled={!selectedStudent || downloadingIndividual}
        >
          {downloadingIndividual ? 'Downloading...' : '📥 Download Individual Report (PDF)'}
        </button>
      </div>
      </div>

      <div>
        <h2 style={modernStyles.sectionHeader}>📊 Class Marklist</h2>

        {/* Filters */}
        <div className="no-print" style={{ display: 'flex', gap: '1em', alignItems: 'center', marginBottom: '1em', flexWrap: 'wrap' }}>
          <div>
            <label htmlFor="marklistClassFilter" style={{ marginRight: '0.5em' }}>
              Select Class for Marklist:
            </label>
            <select
              id="marklistClassFilter"
              value={marklistClass}
              onChange={(e) => setMarklistClass(e.target.value)}
              style={{ padding: '0.5em', borderRadius: '4px', border: '1px solid #ccc' }}
            >
              {availableClasses.map(className => (
                <option key={className} value={className}>
                  {className}
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginLeft: 'auto', fontWeight: 'bold' }}>
            Showing {marklistStudents.length} student{marklistStudents.length !== 1 ? 's' : ''}
          </div>
        </div>

        <div ref={classRef} style={styles.report} className="print-container">
          <ClassMarklist 
            students={marklistStudents.filter(Boolean)} 
            selectedClass={marklistClass !== 'All Classes' ? marklistClass : null}
          />
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={handlePrintClass}
            style={styles.button}
            disabled={marklistStudents.length === 0}
          >
            Print Class Marklist ({printOrientation})
          </button>
          <button
            onClick={handleDownloadClass}
            style={{
              ...styles.button,
              backgroundColor: '#28a745',
              opacity: downloadingClass ? 0.7 : 1,
              cursor: downloadingClass ? 'wait' : (marklistStudents.length === 0 ? 'not-allowed' : 'pointer')
            }}
            disabled={marklistStudents.length === 0 || downloadingClass}
          >
            {downloadingClass ? 'Downloading...' : '📥 Download Class Marklist (PDF)'}
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};

export default Reports;