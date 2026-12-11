const PDFDocument = require('pdfkit');

function generateReportPdf(snapshot) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 45,
      bufferPages: true,
      info: {
        Title: 'Skills Assessment Report',
        Author: 'Skills Assessment Platform',
        Subject: snapshot.reference,
      },
    });

    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    try {
      const heading = (text) => {
        doc
          .moveDown()
          .font('Helvetica-Bold')
          .fontSize(14)
          .fillColor('#17365D')
          .text(text);

        doc.moveDown(0.5);
      };

      const paragraph = (text) => {
        doc
          .font('Helvetica')
          .fontSize(10)
          .fillColor('#222222')
          .text(String(text ?? 'Not provided'), {
            lineGap: 3,
          });
      };

      doc
        .font('Helvetica-Bold')
        .fontSize(22)
        .fillColor('#17365D')
        .text('SKILLS ASSESSMENT', {
          align: 'center',
        });

      doc.fontSize(16).text('Assessment Report', {
        align: 'center',
      });

      doc.moveDown();

      paragraph(`Reference: ${snapshot.reference}`);
      paragraph(`Issued: ${snapshot.issued_at}`);

      heading('Candidate Information');

      paragraph(`Name: ${snapshot.candidate.full_name}`);

      heading('Assessment Information');

      paragraph(`Task: ${snapshot.task.title}`);
      paragraph(`Version: ${snapshot.task.version_number}`);
      paragraph(`Rubric: ${snapshot.rubric.title}`);

      heading('Final Assessment Result');

      doc
        .font('Helvetica-Bold')
        .fontSize(32)
        .fillColor('#17365D')
        .text(`${snapshot.result.final_score.toFixed(2)}%`);

      const methods = {
        primary: 'Primary assessment',
        average: 'Average of independent assessments',
        moderated: 'Moderated assessment result',
      };

      paragraph(`Calculation: ${methods[snapshot.result.calculation_method]}`);

      paragraph(
        `Second review required: ${
          snapshot.result.second_review_required ? 'Yes' : 'No'
        }`
      );

      for (const review of snapshot.reviews) {
        heading(
          review.review_type === 'primary'
            ? 'Primary Assessment'
            : 'Independent Secondary Assessment'
        );

        paragraph(`Overall score: ${review.overall_score.toFixed(2)}%`);

        for (const criterion of snapshot.rubric.criteria) {
          const score = review.scores.find(
            (item) => item.criterion_id === criterion.id
          );

          doc.moveDown(0.5);

          paragraph(criterion.name);
          paragraph(`Weight: ${criterion.weight}%`);

          paragraph(`Score: ${score?.score ?? 'N/A'} / ${criterion.max_score}`);

          if (score?.comment) {
            paragraph(`Comment: ${score.comment}`);
          }
        }

        doc.moveDown();

        paragraph('Assessment feedback:');
        paragraph(review.feedback);
      }

      heading('Report Information');

      paragraph(
        'This report records the assessment result at the time of issuance.'
      );

      paragraph('Retain the report reference for future verification.');

      const pages = doc.bufferedPageRange();

      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(pages.start + i);

        const bottom = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;

        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#666666')
          .text(
            `Skills Assessment Platform | Page ${i + 1} of ${pages.count}`,
            45,
            doc.page.height - 30,
            {
              align: 'center',
              lineBreak: false,
            }
          );

        doc.page.margins.bottom = bottom;
      }

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

module.exports = {
  generateReportPdf,
};
